// The Range Solver's hit probability: Hit Probability's own engine
// (engine/spotter-corrected.js) and the target's own scoring function, fed
// with what the Range Solver knows about the shot and these assumptions:
//
// - The rifle is held or dialed exactly on the solved point, so the mean
//   point of impact is the target's point of aim.
// - The shooter's own dispersion is the active cartridge's, from the
//   Arsenal: its muzzle-velocity SD and its precision. A precision recorded
//   for the rifle alone (bench) gets a Marksman shooter, prone with a bipod,
//   on top, looking through high-power optics (no sights term: this is a
//   scope view); a combined precision (rifle, cartridge and shooter) is used as
//   recorded. Without both values there is no answer.
// - The condition errors are the typical ones (typical-condition-errors.js).
// - The second shot follows one sighting shot, corrected by a Master
//   spotter.
//
// The two numbers are the first shot's chance and the corrected second
// shot's own; the two dispersions behind the first one (own and condition
// errors, per-axis SDs in metres at the target) are what the scope view's
// 95% ellipses draw.
import { computeSpotterCorrected } from './engine/spotter-corrected.js';
import { SHOOTER_SKILL_PRESETS, SIGHTS_PRESETS } from './ui/precision-preset-field.js';
import { POSITIONS } from './ui/rifle-precision-inputs.js';
import { presetValue } from './hit-probability-presets.js';
import { TARGET_SIZE_FIELDS } from './target-shape.js';

export const BENCH_ONLY_SHOOTER_SKILL_KEY = 'marksman';
export const BENCH_ONLY_POSITION_KEY = 'proneBipod';
export const BENCH_ONLY_SIGHTS_KEY = 'opticsHigh';
export const SPOTTER_KEY = 'master';
const SIGHTING_SHOT_COUNT = 1;

// Whether the active cartridge's extras (rifle-section.js's
// onLibraryCartridgeChange payload) carry both values the answer needs.
export function hasHitProbabilityInputs(extras) {
  return !!extras
    && Number.isFinite(extras.muzzleVelocitySD) && extras.muzzleVelocitySD > 0
    && !!extras.precision && (extras.precision.mode === 'own' || extras.precision.mode === 'combined')
    && Number.isFinite(extras.precision.r50Rad) && extras.precision.r50Rad > 0;
}

// The engine's `ownErrors` for a cartridge's extras (see the module comment).
export function ownErrorsFromCartridge(extras) {
  const { muzzleVelocitySD, precision } = extras;
  if (precision.mode === 'combined') {
    return {
      muzzleVelocitySD,
      precisionMode: 'simplified',
      simplified: { value: precision.r50Rad, convention: 'r50' }
    };
  }
  const shooter = SHOOTER_SKILL_PRESETS.find((p) => p.key === BENCH_ONLY_SHOOTER_SKILL_KEY);
  const position = POSITIONS.find((p) => p.key === BENCH_ONLY_POSITION_KEY);
  const sights = SIGHTS_PRESETS.find((p) => p.key === BENCH_ONLY_SIGHTS_KEY);
  return {
    muzzleVelocitySD,
    precisionMode: 'detailed',
    detailed: { benchR50: precision.r50Rad, sightsR50: sights.value, shooterR50: shooter.value, positionH: position.h, positionV: position.v }
  };
}

const totalOf = (zones) => Math.min(1, Math.max(0, zones.reduce((sum, z) => sum + z.probability, 0)));

// `nominalStateBase`: the Range Solver's shot state without the target's
// line of sight (its wind, spin drift and Earth effects are replaced here: the engine
// measures the wind error against a still-air nominal, and leaves spin
// drift out, as Hit Probability does). `shape`: the target's shape
// (target-shape.js), whose sizes a user-sized target's scoring function
// reads. `hitProbabilityFn`: that target's scoring function
// (targets.js's loadTargetFunction). Returns null without the cartridge's
// values or on anything unsolvable.
export function rangeSolverHitProbability({
  nominalStateBase, rangeM, losAngleRad, shape, hitProbabilityFn, cartridgeExtras, conditionErrors
}) {
  if (!hasHitProbabilityInputs(cartridgeExtras) || !hitProbabilityFn || !(rangeM > 0)) return null;
  const nominalState = {
    ...nominalStateBase, losAngleRad,
    windSpeed: 0, windAngleRad: Math.PI / 2,
    spinDriftMode: 'off', zeroForSpinDrift: false, zeroDonorBallistics: null,
    // the Earth's effects move the point of impact, not the spread: left out, as in Hit Probability
    coriolisEnabled: false, localGravityEnabled: false
  };
  let result;
  try {
    result = computeSpotterCorrected({
      nominalState, targetRange: rangeM, battleZeroRange: null,
      ownErrors: ownErrorsFromCartridge(cartridgeExtras), conditionErrors,
      sightingShotCount: SIGHTING_SHOT_COUNT,
      spotterMeasureRad: presetValue('spotterMeasure', SPOTTER_KEY)
    });
  } catch {
    return null;
  }
  const { sighting, corrected } = result;
  const dims = TARGET_SIZE_FIELDS[shape.id] ? shape : null;
  // Aimed at the solved point: no offset for either shot.
  const firstShot = totalOf(hitProbabilityFn(sighting.sdX, sighting.sdY, 0, 0, dims));
  const correctedShot = totalOf(hitProbabilityFn(corrected.sdX, corrected.sdY, 0, 0, dims));
  const answer = {
    firstShot, correctedShot,
    own: { sdX: sighting.ownSdX, sdY: sighting.ownSdY },
    condition: { sdX: sighting.conditionSdX, sdY: sighting.conditionSdY }
  };
  const numbers = [firstShot, correctedShot, answer.own.sdX, answer.own.sdY, answer.condition.sdX, answer.condition.sdY];
  return numbers.every(Number.isFinite) ? answer : null;
}
