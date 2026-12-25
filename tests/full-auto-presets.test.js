import test from 'node:test';
import assert from 'node:assert/strict';
import {
  FULL_AUTO_PATTERN_KEYS, FULL_AUTO_CUSTOM_PATTERN_KEY, SHOOTER_CLASSES, BURST_LENGTH_KEYS,
  burstRounds, positionFactors, resolveBurstDispersion, effectivePatternKey,
  isImplausiblyPreciseBench, patternFirstRoundR50Rad, patternBenchR50Rad, patternAimR50Rad, patternBurstFactor, patternClimbRad, patternClimbDirection, patternMounted,
  LATER_ROUND_SHARE, INSTABILITY_SHARE, OFF_BIPOD_CLIMB_FACTOR
} from '../src/full-auto-presets.js';
import { probableErrorToSD, sdToR50 } from '../src/engine/dispersion-sources.js';
import { mradToRad, radToMrad } from '../src/quantity.js';
import { BENCH_PRECISION_PRESETS } from '../src/ui/precision-preset-field.js';

test('burst lengths: short as the tables are computed, long 10, suppressive a magazine or belt segment', () => {
  const lengths = Object.fromEntries(FULL_AUTO_PATTERN_KEYS.map((k) => [k, BURST_LENGTH_KEYS.map((l) => burstRounds(k, l))]));
  assert.deepEqual(lengths, {
    arLowRecoil: [3, 10, 30], arHeavyRecoil: [3, 10, 30], lmgLowRecoil: [3, 10, 45], lmgHeavyRecoil: [3, 10, 45], gpmg: [5, 10, 50], mountedMg: [5, 10, 50]
  });
});

test('a named pattern resolves to the tables\' own first-round spread, burst factor and climb', () => {
  const d = resolveBurstDispersion({ patternKey: 'arHeavyRecoil', lastPatternKey: 'arHeavyRecoil', shooterClass: 'expert', positionKey: 'proneBipod' });
  const first = probableErrorToSD(mradToRad(0.4));
  assert.ok(Math.abs(d.firstRoundSD - first) < 1e-12);
  const laterTotal = first * 3.15;
  assert.ok(Math.abs(d.laterRoundSD - LATER_ROUND_SHARE * laterTotal) < 1e-12);
  assert.ok(Math.abs(d.instabilitySD - INSTABILITY_SHARE * laterTotal) < 1e-12);
  assert.ok(Math.abs(d.laterRoundSD ** 2 + d.instabilitySD ** 2 - laterTotal ** 2) < 1e-18, 'the split keeps the later rounds\' total spread');
  assert.ok(Math.abs(radToMrad(d.climbRad) - 1.55) < 1e-12);
  assert.equal(d.sharesCentre, false);
});

test('the AK-74 Expert first round is widened by 6 % at the base position only; later rounds and other positions keep the tables\' values', () => {
  const at = (positionKey) => resolveBurstDispersion({ patternKey: 'arLowRecoil', lastPatternKey: 'arLowRecoil', shooterClass: 'expert', positionKey });
  const tableFirst = probableErrorToSD(mradToRad(0.316));
  const base = at('proneBipod');
  assert.ok(Math.abs(base.firstRoundSD / tableFirst - 1.06) < 1e-9, 'first round at the base: the table\'s x 1.06');
  const tableLaterTotal = tableFirst * 2.24;
  assert.ok(Math.abs(Math.hypot(base.laterRoundSD, base.instabilitySD) / tableLaterTotal - 1) < 1e-9, 'later rounds: the table\'s total');
  assert.ok(Math.abs(radToMrad(base.climbRad) - 0.9) < 1e-12);
  const standing = at('standing');
  assert.ok(Math.abs(standing.firstRoundSD / (tableFirst * 3.01) - 1) < 1e-9, 'standing: the table\'s first round times its multiplier');
  assert.ok(Math.abs(Math.hypot(standing.laterRoundSD, standing.instabilitySD) / (tableLaterTotal * 6.01) - 1) < 1e-9);
  // the Average shooter is not calibrated
  const average = resolveBurstDispersion({ patternKey: 'arLowRecoil', lastPatternKey: 'arLowRecoil', shooterClass: 'average', positionKey: 'proneBipod' });
  assert.ok(Math.abs(average.firstRoundSD - probableErrorToSD(mradToRad(0.4))) < 1e-12);
});

test('a light machine gun off its bipod climbs more than its later rounds\' position multiplier; other weapons and the base do not', () => {
  for (const key of ['lmgLowRecoil', 'lmgHeavyRecoil']) for (const pos of ['kneeling', 'standing', 'quickHalt']) {
    const f = positionFactors(key, 'expert', pos);
    assert.ok(Math.abs(f.climb - f.later * OFF_BIPOD_CLIMB_FACTOR) < 1e-12, `${key} ${pos}`);
    const d = resolveBurstDispersion({ patternKey: key, lastPatternKey: key, shooterClass: 'expert', positionKey: pos });
    assert.ok(Math.abs(d.climbRad - patternClimbRad(key) * f.later * OFF_BIPOD_CLIMB_FACTOR) < 1e-15);
  }
  assert.equal(positionFactors('lmgLowRecoil', 'expert', 'proneBipod').climb, 1);
  assert.equal(positionFactors('lmgLowRecoil', 'expert', 'proneOffhand').climb, 1, 'no table entry: the base, on the bipod');
  const rifle = positionFactors('arHeavyRecoil', 'expert', 'standing');
  assert.equal(rifle.climb, rifle.later);
});

test('average shooters scatter more than experts for every pattern held by a shooter, and the heavy-recoil pattern more than the low-recoil one', () => {
  for (const key of FULL_AUTO_PATTERN_KEYS.filter((k) => !patternMounted(k))) {
    const expert = resolveBurstDispersion({ patternKey: key, lastPatternKey: key, shooterClass: 'expert', positionKey: 'proneBipod' });
    const average = resolveBurstDispersion({ patternKey: key, lastPatternKey: key, shooterClass: 'average', positionKey: 'proneBipod' });
    assert.ok(average.firstRoundSD > expert.firstRoundSD, key);
    assert.ok(average.laterRoundSD > expert.laterRoundSD, key);
  }
  const low = resolveBurstDispersion({ patternKey: 'arLowRecoil', lastPatternKey: 'arLowRecoil', shooterClass: 'expert', positionKey: 'proneBipod' });
  const heavy = resolveBurstDispersion({ patternKey: 'arHeavyRecoil', lastPatternKey: 'arHeavyRecoil', shooterClass: 'expert', positionKey: 'proneBipod' });
  assert.ok(heavy.laterRoundSD > low.laterRoundSD && heavy.climbRad > low.climbRad);
});

test('only the machine guns (general-purpose and mounted) have their first round share the burst centre, and they have no climb', () => {
  for (const key of FULL_AUTO_PATTERN_KEYS) {
    const d = resolveBurstDispersion({ patternKey: key, lastPatternKey: key, shooterClass: 'expert', positionKey: 'proneBipod' });
    assert.equal(d.sharesCentre, key === 'gpmg' || key === 'mountedMg', key);
  }
  assert.equal(patternClimbRad('gpmg'), 0);
  assert.equal(patternClimbRad('mountedMg'), 0);
});

test('the mounted MG: the PKT\'s tables (one class, no positions), its bench preset reproducing it, and no shooter class, position or aiming term', () => {
  const at = (shooterClass, positionKey) => resolveBurstDispersion({ patternKey: 'mountedMg', lastPatternKey: 'mountedMg', shooterClass, positionKey });
  const base = at('expert', 'proneBipod');
  assert.equal(base.mounted, true);
  // per round: the 0.69 mrad R50 preset; total about the aim point: the tables' 0.433 mrad median (within the rounding)
  assert.equal(patternBenchR50Rad('mountedMg'), BENCH_PRECISION_PRESETS.find((p) => p.key === 'pktBurst').value);
  assert.ok(Math.abs(sdToR50(base.firstRoundSD) / (patternBenchR50Rad('mountedMg') * 0.7 * 1.1) - 1) < 1e-9);
  assert.ok(Math.abs(Math.hypot(base.laterRoundSD, base.instabilitySD) / probableErrorToSD(mradToRad(0.433)) - 1) < 0.005);
  assert.equal(patternAimR50Rad('mountedMg', 'expert'), 0);
  // shooter class and position do not apply
  for (const cls of SHOOTER_CLASSES) for (const pos of ['fullySupported', 'proneOffhand', 'kneeling', 'standing', 'quickHalt']) {
    const d = at(cls, pos);
    for (const field of ['firstRoundSD', 'laterRoundSD', 'instabilitySD']) assert.equal(d[field], base[field], `${cls} ${pos} ${field}`);
  }
  // about half the PK's spread on its bipod
  const pk = resolveBurstDispersion({ patternKey: 'gpmg', lastPatternKey: 'gpmg', shooterClass: 'expert', positionKey: 'proneBipod' });
  const ratio = Math.hypot(base.laterRoundSD, base.instabilitySD) / Math.hypot(pk.laterRoundSD, pk.instabilitySD);
  assert.ok(ratio > 0.45 && ratio < 0.5, `${ratio}`);
});

test('a custom pattern marked as mounted drops the shooter class, the position and the aiming term; unmarked it keeps them', () => {
  const custom = (mounted) => ({ benchR50Rad: mradToRad(0.5), burstFactor: 2, climbRad: mradToRad(1), climbDirection: 'up45', mounted });
  const resolve = (mounted, shooterClass, positionKey) => resolveBurstDispersion({ patternKey: FULL_AUTO_CUSTOM_PATTERN_KEY, lastPatternKey: 'arHeavyRecoil', shooterClass, positionKey, custom: custom(mounted) });
  const mountedBase = resolve(true, 'expert', 'proneBipod');
  assert.ok(Math.abs(sdToR50(mountedBase.firstRoundSD) - mradToRad(0.5)) < 1e-15, 'the bench alone');
  assert.ok(Math.abs(Math.hypot(mountedBase.laterRoundSD, mountedBase.instabilitySD) - 2 * mountedBase.firstRoundSD) < 1e-15);
  assert.ok(Math.abs(mountedBase.climbRad - mradToRad(1)) < 1e-15);
  for (const [cls, pos] of [['average', 'standing'], ['expert', 'quickHalt']]) {
    const d = resolve(true, cls, pos);
    assert.equal(d.firstRoundSD, mountedBase.firstRoundSD); assert.equal(d.laterRoundSD, mountedBase.laterRoundSD); assert.equal(d.climbRad, mountedBase.climbRad);
  }
  const held = resolve(false, 'average', 'standing');
  assert.ok(held.firstRoundSD > mountedBase.firstRoundSD && held.climbRad > mountedBase.climbRad);
  assert.equal(held.mounted, false);
  // a named pattern ignores the custom block's mark
  const named = resolveBurstDispersion({ patternKey: 'arHeavyRecoil', lastPatternKey: 'arHeavyRecoil', shooterClass: 'average', positionKey: 'standing', custom: custom(true) });
  assert.equal(named.mounted, false);
});

test('the general-purpose machine gun scatters every round alike, at the tables\' total about the aim point', () => {
  for (const shooterClass of ['expert', 'average']) {
    for (const positionKey of ['proneBipod', 'quickHalt']) {
      const d = resolveBurstDispersion({ patternKey: 'gpmg', lastPatternKey: 'gpmg', shooterClass, positionKey });
      assert.equal(d.firstRoundSD, d.laterRoundSD, `${shooterClass} ${positionKey}`);
      assert.equal(d.position.first, d.position.later);
    }
  }
  // Expert, base position: per round with the centre's instability, the tables' total (0.906 mrad median deviation)
  const d = resolveBurstDispersion({ patternKey: 'gpmg', lastPatternKey: 'gpmg', shooterClass: 'expert', positionKey: 'proneBipod' });
  assert.ok(Math.abs(Math.hypot(d.firstRoundSD, d.instabilitySD) / probableErrorToSD(mradToRad(0.906)) - 1) < 0.002);
});

test('positions: the base positions change nothing, tabulated ones scale first and later rounds, others fall back to the base', () => {
  for (const base of ['fullySupported', 'proneBipod']) {
    assert.deepEqual(positionFactors('arLowRecoil', 'expert', base), { first: 1, later: 1, climb: 1, tabulated: true });
  }
  assert.deepEqual(positionFactors('arHeavyRecoil', 'expert', 'standing'), { first: 3.15, later: 5.7, climb: 5.7, tabulated: true });
  // the tables have no prone-offhand entry for the light machine guns, nor kneeling for the GPMG, whose one row off the
  // bipod (standing, on the move, short halt) stands for both standing and quick halt
  assert.deepEqual(positionFactors('lmgLowRecoil', 'expert', 'proneOffhand'), { first: 1, later: 1, climb: 1, tabulated: false });
  assert.deepEqual(positionFactors('gpmg', 'average', 'kneeling'), { first: 1, later: 1, climb: 1, tabulated: false });
  assert.deepEqual(positionFactors('gpmg', 'expert', 'standing'), positionFactors('gpmg', 'expert', 'quickHalt'));
  assert.deepEqual(positionFactors('gpmg', 'average', 'standing'), { first: 8.03, later: 6.49, climb: 6.49, tabulated: true });
  const base = resolveBurstDispersion({ patternKey: 'arHeavyRecoil', lastPatternKey: 'arHeavyRecoil', shooterClass: 'average', positionKey: 'proneBipod' });
  const standing = resolveBurstDispersion({ patternKey: 'arHeavyRecoil', lastPatternKey: 'arHeavyRecoil', shooterClass: 'average', positionKey: 'standing' });
  assert.ok(Math.abs(standing.firstRoundSD / base.firstRoundSD - 4.56) < 1e-9);
  assert.ok(Math.abs(standing.laterRoundSD / base.laterRoundSD - 3.7) < 1e-9);
  assert.ok(Math.abs(standing.climbRad / base.climbRad - 3.7) < 1e-9, 'the climb follows the later rounds');
});

test('a custom pattern adds the last pattern\'s aiming term to the typed bench precision, and lays its class and position factors over the rest', () => {
  const custom = { benchR50Rad: mradToRad(0.5), burstFactor: 2, climbRad: mradToRad(1) };
  const expert = resolveBurstDispersion({ patternKey: FULL_AUTO_CUSTOM_PATTERN_KEY, lastPatternKey: 'arHeavyRecoil', shooterClass: 'expert', positionKey: 'proneBipod', custom });
  assert.ok(Math.abs(sdToR50(expert.firstRoundSD) - Math.hypot(mradToRad(0.5), patternAimR50Rad('arHeavyRecoil', 'expert'))) < 1e-12);
  assert.ok(Math.abs(expert.laterRoundSD ** 2 + expert.instabilitySD ** 2 - (expert.firstRoundSD * 2) ** 2) < 1e-18);
  assert.ok(Math.abs(expert.climbRad - mradToRad(1)) < 1e-12);
  const average = resolveBurstDispersion({ patternKey: FULL_AUTO_CUSTOM_PATTERN_KEY, lastPatternKey: 'arHeavyRecoil', shooterClass: 'average', positionKey: 'proneBipod', custom });
  assert.ok(Math.abs(sdToR50(average.firstRoundSD) - Math.hypot(mradToRad(0.5), patternAimR50Rad('arHeavyRecoil', 'average'))) < 1e-12, 'the Average shooter\'s aiming term');
  assert.ok(average.firstRoundSD > expert.firstRoundSD);
  assert.equal(effectivePatternKey(FULL_AUTO_CUSTOM_PATTERN_KEY, 'lmgLowRecoil'), 'lmgLowRecoil');
  assert.equal(effectivePatternKey('gpmg', 'lmgLowRecoil'), 'gpmg');
});

test('the pattern values a custom entry starts from reproduce the pattern itself, for both shooter classes', () => {
  for (const key of FULL_AUTO_PATTERN_KEYS) for (const shooterClass of SHOOTER_CLASSES) {
    const named = resolveBurstDispersion({ patternKey: key, lastPatternKey: key, shooterClass, positionKey: 'kneeling' });
    const custom = resolveBurstDispersion({
      patternKey: FULL_AUTO_CUSTOM_PATTERN_KEY, lastPatternKey: key, shooterClass, positionKey: 'kneeling',
      custom: { benchR50Rad: patternBenchR50Rad(key), burstFactor: patternBurstFactor(key), climbRad: patternClimbRad(key), climbDirection: patternClimbDirection(key) }
    });
    for (const field of ['firstRoundSD', 'laterRoundSD', 'instabilitySD', 'climbRad']) {
      assert.ok(Math.abs(named[field] - custom[field]) <= 1e-12 * Math.max(1e-6, Math.abs(named[field])), `${key} ${shooterClass} ${field}`);
    }
    assert.equal(custom.climbDirection, named.climbDirection, `${key} ${shooterClass} climb direction`);
  }
});

test('bench precisions: the assault rifles\' are the tool\'s presets, the machine guns\' follow from the tables with a rifle\'s aiming term', () => {
  const preset = (key) => BENCH_PRECISION_PRESETS.find((p) => p.key === key).value;
  assert.equal(patternBenchR50Rad('arLowRecoil'), preset('ak74'));
  assert.equal(patternBenchR50Rad('arHeavyRecoil'), preset('akmAk47'));
  // the RPK's Expert first round equals the AKM's in the tables, so with the AKM's aiming term so does its bench
  assert.equal(patternBenchR50Rad('lmgHeavyRecoil'), preset('akmAk47'));
  const near = (a, b) => Math.abs(a - b) < mradToRad(0.0005);
  // rounded to 0.01 mrad: the tool's RPK-74 and PKM (burst) presets (with the AK-74 Expert's calibrated aiming term)
  assert.equal(patternBenchR50Rad('lmgLowRecoil'), preset('rpk74'));
  assert.equal(patternBenchR50Rad('gpmg'), preset('pkmBurst'));
  // the RPK-74's Expert has the AK-74's aiming term; the PK's lies between the two rifles'
  assert.ok(near(patternAimR50Rad('lmgLowRecoil', 'expert'), patternAimR50Rad('arLowRecoil', 'expert')));
  const pk = patternAimR50Rad('gpmg', 'expert');
  assert.ok(pk > patternAimR50Rad('arLowRecoil', 'expert') && pk < patternAimR50Rad('arHeavyRecoil', 'expert'));
  for (const key of FULL_AUTO_PATTERN_KEYS) for (const cls of SHOOTER_CLASSES) {
    assert.ok(Math.abs(Math.hypot(patternBenchR50Rad(key), patternAimR50Rad(key, cls)) / patternFirstRoundR50Rad(key, cls) - 1) < 1e-12, `${key} ${cls}`);
  }
});

test('a bench precision under half the AK-74\'s is implausible for a burst weapon', () => {
  const reference = patternBenchR50Rad('arLowRecoil');
  assert.equal(isImplausiblyPreciseBench(reference * 0.49), true);
  assert.equal(isImplausiblyPreciseBench(reference * 0.51), false);
  assert.equal(isImplausiblyPreciseBench(mradToRad(0.14)), true, 'a DMR rifle\'s bench precision');
  assert.equal(isImplausiblyPreciseBench(mradToRad(0.32)), false, 'an M4/M16\'s bench precision');
});

test('every shooter class and pattern is tabulated', () => {
  for (const key of FULL_AUTO_PATTERN_KEYS) for (const cls of SHOOTER_CLASSES) {
    assert.ok(Number.isFinite(resolveBurstDispersion({ patternKey: key, lastPatternKey: key, shooterClass: cls, positionKey: 'quickHalt' }).firstRoundSD));
  }
});

test('the braked 5.45 mm weapons climb in a random direction, the others up and to the right; a custom pattern takes its own', () => {
  const expected = { arLowRecoil: 'random', lmgLowRecoil: 'random', arHeavyRecoil: 'up45', lmgHeavyRecoil: 'up45' };
  for (const [key, direction] of Object.entries(expected)) {
    assert.equal(patternClimbDirection(key), direction, key);
    assert.equal(resolveBurstDispersion({ patternKey: key, lastPatternKey: key, shooterClass: 'expert', positionKey: 'proneBipod' }).climbDirection, direction, key);
  }
  // a named pattern keeps its own direction whatever the custom block holds
  const named = resolveBurstDispersion({ patternKey: 'arHeavyRecoil', lastPatternKey: 'arHeavyRecoil', shooterClass: 'expert', positionKey: 'proneBipod',
    custom: { benchR50Rad: mradToRad(0.5), burstFactor: 2, climbRad: mradToRad(1), climbDirection: 'random' } });
  assert.equal(named.climbDirection, 'up45');
  const custom = resolveBurstDispersion({ patternKey: FULL_AUTO_CUSTOM_PATTERN_KEY, lastPatternKey: 'arLowRecoil', shooterClass: 'expert', positionKey: 'proneBipod',
    custom: { benchR50Rad: mradToRad(0.5), burstFactor: 2, climbRad: mradToRad(1), climbDirection: 'up45' } });
  assert.equal(custom.climbDirection, 'up45');
});
