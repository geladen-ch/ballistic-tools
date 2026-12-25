// The dispersion patterns of the Hit Probability tool's "Full auto" scenario, in SI (angles in rad): how a
// weapon's rounds scatter in a burst, for the two shooter classes and the shooting positions of the Soviet small
// arms firing tables (ТС/ГРАУ № 61, 1977), which give them per weapon: the median deviation of the first round,
// the total median deviation of the later rounds (the rounds after the first, about the aim point), and
// multipliers for each shooting position. The tables' own classes are their "best" shooters (here Expert) and
// "average" shooters (here Average).
//
// Reduced here to what a burst needs, from the tables' angular values at 100-300 m (where the spread grows in
// proportion to range; the further growth the tables show beyond is the muzzle-velocity spread, which the
// engine adds through the trajectory, plus a lateral creep that is left out):
//   - the first round's spread and the burst factor (the later rounds' total spread as a multiple of it),
//     each as one isotropic median deviation;
//   - the climb: how far the later rounds' centre lies from the first round's, as one radial distance;
//   - the position multipliers on the first round's spread and on the later rounds' total spread.
// The later rounds' total spread is split into the per-round scatter and the burst-to-burst instability of
// their centre with fixed shares (the split that reproduces the tables' own rounds-needed figures about as well
// as their separate columns do).
//
// Climb is not tabulated in the firing tables; it is the distance that makes the model reproduce the tables'
// rounds-needed figures (same for both shooter classes). The tables leave its direction open (every target is
// symmetric); a weapon with an effective muzzle brake (the 5.45 mm AK-74 and RPK-74) climbs in a random direction,
// the others up and to the right.
import { mradToRad } from './quantity.js';
import { probableErrorToSD, r50ToSD, sdToR50 } from './engine/dispersion-sources.js';

export const FULL_AUTO_PATTERN_KEYS = ['arLowRecoil', 'arHeavyRecoil', 'lmgLowRecoil', 'lmgHeavyRecoil', 'gpmg', 'mountedMg'];
// The pattern choice that takes the first-round spread, burst factor and climb from the user (also its translation key).
export const FULL_AUTO_CUSTOM_PATTERN_KEY = 'custom';
export const DEFAULT_FULL_AUTO_PATTERN_KEY = 'arLowRecoil';

export const SHOOTER_CLASSES = ['expert', 'average'];
export const DEFAULT_SHOOTER_CLASS = 'expert';

// Shares of the later rounds' total spread: the per-round scatter, and the instability of the burst's centre
// (the rest, in quadrature).
export const LATER_ROUND_SHARE = 0.7;
export const INSTABILITY_SHARE = Math.sqrt(1 - LATER_ROUND_SHARE * LATER_ROUND_SHARE);

// The mounted machine gun's per-round spread as a median deviation (mrad): its 0.69 mrad R50 bench preset.
const MOUNTED_MG_BENCH_R50_MRAD = 0.69;
// (an R50 back to the median deviation of the same spread: both are proportional to its standard deviation)
const MOUNTED_MG_FIRST_MEDIAN_MRAD = r50ToSD(MOUNTED_MG_BENCH_R50_MRAD) / probableErrorToSD(1);

// Position multipliers (first round, later rounds) against the base position, keyed by this tool's Position
// choices; the climb follows the later rounds' (see OFF_BIPOD_CLIMB_FACTOR for the light machine guns). The base position, a rest or a bipod, is the table's own and stands for both "fully supported" and
// "prone, bipod/supported"; a position a weapon has no table entry for is taken as the base.
const TABLE = {
  arLowRecoil: {
    kind: 'rifle', climb: mradToRad(0.9), climbDirection: 'random',
    expert: { first: 0.316, burstFactor: 2.24, positions: { proneOffhand: [1.55, 3.08], kneeling: [2.52, 4.73], standing: [3.01, 6.01], quickHalt: [4.56, 7.14] } },
    average: { first: 0.4, burstFactor: 5.51, positions: { proneOffhand: [1.6, 1.44], kneeling: [2.5, 2.34], standing: [3.82, 3.16], quickHalt: [6.0, 3.05] } }
  },
  arHeavyRecoil: {
    kind: 'rifle', climb: mradToRad(1.55), climbDirection: 'up45',
    expert: { first: 0.4, burstFactor: 3.15, positions: { proneOffhand: [1.6, 3.92], kneeling: [2.85, 3.9], standing: [3.15, 5.7], quickHalt: [4.35, 5.92] } },
    average: { first: 0.6, burstFactor: 5.0, positions: { proneOffhand: [1.97, 2.3], kneeling: [2.79, 2.95], standing: [4.56, 3.7], quickHalt: [6.01, 4.25] } }
  },
  lmgLowRecoil: {
    kind: 'lightMg', climb: mradToRad(0.6), climbDirection: 'random',
    expert: { first: 0.3, burstFactor: 1.67, positions: { kneeling: [3.37, 6.81], standing: [4.5, 7.5], quickHalt: [6.82, 8.08] } },
    average: { first: 0.4, burstFactor: 3.26, positions: { kneeling: [3.6, 3.87], standing: [4.86, 4.84], quickHalt: [6.25, 5.03] } }
  },
  lmgHeavyRecoil: {
    kind: 'lightMg', climb: mradToRad(0.7), climbDirection: 'up45',
    expert: { first: 0.4, burstFactor: 2.16, positions: { kneeling: [3.23, 5.97], standing: [3.65, 6.92], quickHalt: [5.76, 8.13] } },
    average: { first: 0.608, burstFactor: 2.84, positions: { kneeling: [2.81, 5.1], standing: [4.61, 5.78], quickHalt: [6.41, 5.87] } }
  },
  // The general-purpose machine gun's tables make no first/later distinction: every round, the first included,
  // scatters about the burst's centre with the same per-round spread, and there is no climb. Its "first round"
  // spread is the tables' per-round scatter, the base of its burst factor; the rounds themselves, the first
  // included, take the later rounds' share of the total (see resolveBurstDispersion), and of the position
  // multipliers only the later rounds' applies. Its tables have one row off the bipod, "standing, on the move,
  // with a short halt", which stands for both Standing and Quick halt.
  gpmg: {
    kind: 'gpmg', climb: 0, climbDirection: 'up45', sharesCentre: true,
    expert: { first: 0.707, burstFactor: 1.28, positions: { standing: [8.65, 8.4], quickHalt: [8.65, 8.4] } },
    average: { first: 1.061, burstFactor: 1.53, positions: { standing: [8.03, 6.49], quickHalt: [8.03, 6.49] } }
  },
  // A machine gun on a fixed mount (the PKT, the vehicle version of the PKM, on a vehicle or a lafette): the tables
  // give it one class and no positions (ТС/ГРАУ № 61 Table 41, identical to the PK manual's appendix), so the
  // shooter class, the position and the aiming term do not apply (see `mounted`). Like the PK, every round scatters
  // about the burst's centre, with no climb. Its per-round scatter, 0.394 mrad (median, 100-300 m), is set to the
  // tool's "PKT (burst)" bench preset, 0.69 mrad R50, so that the preset reproduces the pattern; the burst factor
  // gives the tables' total, 0.433 mrad. The tables' rounds-needed figures for it (Table 78) are reproduced to
  // 1400 m with the common split of the later rounds' spread.
  mountedMg: {
    kind: 'mountedMg', climb: 0, climbDirection: 'up45', sharesCentre: true, mounted: true,
    expert: { first: MOUNTED_MG_FIRST_MEDIAN_MRAD, burstFactor: 1.1, positions: {} },
    average: { first: MOUNTED_MG_FIRST_MEDIAN_MRAD, burstFactor: 1.1, positions: {} }
  }
};

// The AK-74 Expert's tabulated first-round spread is too small to reproduce the same tables' own rounds-needed
// figures for 3-round bursts and for single fire (both about 6 % short in spread at the base position); the
// rounds-needed rows for the other positions, on the contrary, follow the tabulated value. The first round at the
// base position is widened by this factor; the burst factor and the first round's position multipliers are
// divided by it, so the later rounds and every other position keep the tables' values.
const AK74_EXPERT_FIRST_ROUND_CALIBRATION = 1.06;
{
  const expert = TABLE.arLowRecoil.expert;
  expert.first *= AK74_EXPERT_FIRST_ROUND_CALIBRATION;
  expert.burstFactor /= AK74_EXPERT_FIRST_ROUND_CALIBRATION;
  for (const factors of Object.values(expert.positions)) factors[0] /= AK74_EXPERT_FIRST_ROUND_CALIBRATION;
}

// A light machine gun fired off its bipod (the tabulated kneeling, standing and short-halt positions) climbs more
// than its later rounds' position multiplier alone says: the tables' rounds-needed rows for those positions want
// this extra factor on the climb (fitted to the RPK-74's and the RPK's rows together; the PK's row needs none, its
// pattern having no climb).
export const OFF_BIPOD_CLIMB_FACTOR = 2.5;

// Burst lengths (rounds) of the three choices, by weapon kind: a short burst as the tables are computed for
// (3 rounds for rifles and light machine guns, 5 for the machine gun), a long one, and the suppressive burst of a
// full magazine or belt segment.
export const BURST_LENGTH_KEYS = ['short', 'long', 'suppressive'];
export const DEFAULT_BURST_LENGTH_KEY = 'short';
const BURST_LENGTHS = {
  rifle: { short: 3, long: 10, suppressive: 30 },
  lightMg: { short: 3, long: 10, suppressive: 45 },
  gpmg: { short: 5, long: 10, suppressive: 50 },
  mountedMg: { short: 5, long: 10, suppressive: 50 }
};

export function burstRounds(patternKey, lengthKey) {
  return BURST_LENGTHS[TABLE[patternKey].kind][lengthKey];
}

// The first-round spread of a pattern's shooter class at the base position, as an R50 (rad) -- the convention of
// the tool's precision fields.
export function patternFirstRoundR50Rad(patternKey, shooterClass = 'expert') {
  return sdToR50(probableErrorToSD(mradToRad(TABLE[patternKey][shooterClass].first)));
}

// A custom pattern takes the weapon's bench precision (R50), and adds to it, in quadrature, the aiming term of the
// shooter class: the shooter's skill and the open iron sights, as the tables' own first-round spread contains
// them. Each pattern's bench precision and aiming terms are such that its bench gives back its tables'
// first-round spread exactly, for both classes.
//
// The assault rifles' bench precisions are the tool's AK74 and AKM/AK47 bench presets. The tables give no bench
// for the machine guns; theirs follow from their Expert first-round spread with the aiming term of an assault
// rifle's Expert taken out: the AK-74's for the RPK-74 and the AKM's for the RPK (the same cartridges and sights),
// and for the PK the mean (in variance) of the two. The PK's is large because its tables' "first round" is the
// per-round scatter within a burst. Rounded to 0.01 mrad, the values of the tool's RPK-74 and PKM (burst) bench presets.
const ASSAULT_RIFLE_BENCH_R50_MRAD = { arLowRecoil: 0.39, arHeavyRecoil: 0.53 };
const firstR50Mrad = (patternKey, shooterClass) => sdToR50(probableErrorToSD(TABLE[patternKey][shooterClass].first));
const aimR50Mrad = (patternKey, shooterClass, benchMrad) => Math.sqrt(Math.max(0, firstR50Mrad(patternKey, shooterClass) ** 2 - benchMrad ** 2));
const expertAimSquared = (patternKey) => aimR50Mrad(patternKey, 'expert', ASSAULT_RIFLE_BENCH_R50_MRAD[patternKey]) ** 2;
const benchFromAim = (patternKey, aimSquared) => Number(Math.sqrt(firstR50Mrad(patternKey, 'expert') ** 2 - aimSquared).toFixed(2));
const BENCH_R50_MRAD = {
  ...ASSAULT_RIFLE_BENCH_R50_MRAD,
  lmgLowRecoil: benchFromAim('lmgLowRecoil', expertAimSquared('arLowRecoil')),
  lmgHeavyRecoil: benchFromAim('lmgHeavyRecoil', expertAimSquared('arHeavyRecoil')),
  gpmg: benchFromAim('gpmg', (expertAimSquared('arLowRecoil') + expertAimSquared('arHeavyRecoil')) / 2),
  // no aiming term on a fixed mount: the bench is the whole per-round spread
  mountedMg: MOUNTED_MG_BENCH_R50_MRAD
};

// A pattern's weapon's bench precision, R50 (rad).
export function patternBenchR50Rad(patternKey) {
  return mradToRad(BENCH_R50_MRAD[patternKey]);
}

// The aiming term (shooter's skill and sights) of a pattern's shooter class, R50 (rad).
export function patternAimR50Rad(patternKey, shooterClass) {
  if (TABLE[patternKey].mounted) return 0;
  return mradToRad(aimR50Mrad(patternKey, shooterClass, BENCH_R50_MRAD[patternKey]));
}

export function patternBurstFactor(patternKey) {
  return TABLE[patternKey].expert.burstFactor;
}

export function patternClimbRad(patternKey) {
  return TABLE[patternKey].climb;
}

// The directions a climb can take: up and to the right at 45 degrees, or random.
export const CLIMB_DIRECTION_KEYS = ['up45', 'random'];

export function patternClimbDirection(patternKey) {
  return TABLE[patternKey].climbDirection;
}

// Presets of the three custom values, one per pattern (the key is also the pattern's translation key).
export const FULL_AUTO_BURST_FACTOR_PRESETS = FULL_AUTO_PATTERN_KEYS.map((key) => ({ key, value: patternBurstFactor(key) }));
export const FULL_AUTO_CLIMB_PRESETS = FULL_AUTO_PATTERN_KEYS.map((key) => ({ key, value: patternClimbRad(key) }));

// A custom bench precision below this fraction of the AK-74's is implausible for a weapon firing bursts.
export const IMPLAUSIBLE_BENCH_FRACTION = 0.5;

export function isImplausiblyPreciseBench(benchR50Rad) {
  return benchR50Rad < IMPLAUSIBLE_BENCH_FRACTION * patternBenchR50Rad('arLowRecoil');
}

// The multipliers a shooting position (one of the tool's Position choices) has in a pattern for a shooter class:
// { first, later, climb, tabulated } -- `tabulated` false when the tables have no entry for it (the base is used).
export function positionFactors(patternKey, shooterClass, positionKey) {
  const entry = TABLE[patternKey][shooterClass].positions[positionKey];
  if (!entry) return { first: 1, later: 1, climb: 1, tabulated: positionKey === 'fullySupported' || positionKey === 'proneBipod' };
  const offBipod = TABLE[patternKey].kind === 'lightMg' ? OFF_BIPOD_CLIMB_FACTOR : 1;
  return { first: entry[0], later: entry[1], climb: entry[1] * offBipod, tabulated: true };
}

// Whether a named pattern is a machine gun on a fixed mount (see TABLE.mountedMg).
export function patternMounted(patternKey) {
  return Boolean(TABLE[patternKey].mounted);
}

// Whether the weapon's first round shares the later rounds' burst centre (see TABLE.gpmg).
export function sharesCentre(patternKey) {
  return Boolean(TABLE[patternKey].sharesCentre);
}

// The pattern a burst length is taken from (a custom pattern follows the last one chosen).
export function effectivePatternKey(patternKey, lastPatternKey) {
  return patternKey === FULL_AUTO_CUSTOM_PATTERN_KEY ? lastPatternKey : patternKey;
}

// The dispersion of a burst, as the angular standard deviations (rad) the engine takes.
//
// A named pattern gives the tables' own values for the shooter class. A custom pattern gives the weapon's bench
// precision (R50, rad), to which the shooter class's aiming term of the last pattern chosen is added (see
// BENCH_R50_MRAD), the burst factor and climb (rad) of an Expert shooter at the base position, and the climb's
// direction; the shooter class's burst factor and the position are laid over them with the multipliers of the
// last pattern chosen.
//
// A machine gun on a fixed mount (the Mounted MG pattern, or a custom pattern marked as mounted) takes neither a
// shooter class (the Expert values stand), nor a position (the base), nor an aiming term (the first round is the
// bench precision alone).
export function resolveBurstDispersion({ patternKey, lastPatternKey, shooterClass, positionKey, custom }) {
  const basePatternKey = effectivePatternKey(patternKey, lastPatternKey);
  const base = TABLE[basePatternKey];
  const isCustom = patternKey === FULL_AUTO_CUSTOM_PATTERN_KEY;
  const mounted = isCustom ? Boolean(custom.mounted) : Boolean(base.mounted);
  const effectiveClass = mounted ? 'expert' : shooterClass;
  const expert = base.expert;
  const classData = base[effectiveClass];

  let firstRoundSD, burstFactor, climbRad, climbDirection;
  if (isCustom) {
    const classBurst = classData.burstFactor / expert.burstFactor;
    const aim = mounted ? 0 : patternAimR50Rad(basePatternKey, effectiveClass);
    firstRoundSD = r50ToSD(Math.hypot(custom.benchR50Rad, aim));
    burstFactor = custom.burstFactor * classBurst;
    climbRad = custom.climbRad;
    climbDirection = custom.climbDirection;
  } else {
    firstRoundSD = probableErrorToSD(mradToRad(classData.first));
    burstFactor = classData.burstFactor;
    climbRad = base.climb;
    climbDirection = base.climbDirection;
  }

  const shares = sharesCentre(basePatternKey);
  const tabulated = mounted ? { first: 1, later: 1, climb: 1, tabulated: false } : positionFactors(basePatternKey, effectiveClass, positionKey);
  // a weapon whose first round shares the burst's centre scatters every round alike (see TABLE.gpmg)
  const position = shares ? { ...tabulated, first: tabulated.later } : tabulated;
  const laterTotalSD = firstRoundSD * burstFactor * position.later;
  const laterRoundSD = LATER_ROUND_SHARE * laterTotalSD;
  return {
    firstRoundSD: shares ? laterRoundSD : firstRoundSD * position.first,
    laterRoundSD,
    instabilitySD: INSTABILITY_SHARE * laterTotalSD,
    climbRad: climbRad * position.climb,
    climbDirection,
    sharesCentre: shares,
    mounted,
    position,
    basePatternKey
  };
}
