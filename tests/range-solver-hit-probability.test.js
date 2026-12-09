import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './helpers/fake-dom.js';

installFakeDom();

const {
  rangeSolverHitProbability, hasHitProbabilityInputs, ownErrorsFromCartridge
} = await import('../src/range-solver-hit-probability.js');
const { computeSpotterCorrected } = await import('../src/engine/spotter-corrected.js');
const { builtInTypicalConditionErrors, toEngineConditionErrors } = await import('../src/typical-condition-errors.js');
const { SHOOTER_SKILL_PRESETS } = await import('../src/ui/precision-preset-field.js');
const fieldG = await import('../src/targets/ch-campagne-g.js');
const gong = await import('../src/targets/circle-gong.js');
const { mradToRad } = await import('../src/quantity.js');

const base = {
  muzzleVelocity: 840, bc: 0.475, dragModel: 'G1', sightHeightM: 0.05,
  windSpeed: 6, windAngleRad: 1.2, spinDriftMode: 'mccoy4dof', zeroForSpinDrift: true,
  tempC: 15, pressurePa: 101325, altitudeM: 0, humidity: 0
};
const bench = { muzzleVelocitySD: 5, precision: { mode: 'own', r50Rad: mradToRad(0.1) } };
const conditionErrors = toEngineConditionErrors(builtInTypicalConditionErrors());
const args = (overrides = {}) => ({
  nominalStateBase: base, rangeM: 600, losAngleRad: 0, shape: { id: 'ch-campagne-g' },
  hitProbabilityFn: fieldG.hitProbability, cartridgeExtras: bench, conditionErrors, ...overrides
});
const total = (zones) => zones.reduce((s, z) => s + z.probability, 0);

test('needs both the muzzle-velocity SD and a precision from the cartridge', () => {
  assert.equal(hasHitProbabilityInputs(bench), true);
  assert.equal(hasHitProbabilityInputs(null), false);
  assert.equal(hasHitProbabilityInputs({ ...bench, muzzleVelocitySD: null }), false);
  assert.equal(hasHitProbabilityInputs({ ...bench, precision: null }), false);
  assert.equal(hasHitProbabilityInputs({ ...bench, precision: { mode: 'own', r50Rad: null } }), false);
  assert.equal(rangeSolverHitProbability(args({ cartridgeExtras: { ...bench, precision: null } })), null);
  assert.equal(rangeSolverHitProbability(args({ cartridgeExtras: null })), null);
});

test('bench precision only: a Marksman shooter, prone with a bipod, high-power optics; a combined precision as recorded', () => {
  const marksman = SHOOTER_SKILL_PRESETS.find((p) => p.key === 'marksman').value;
  assert.equal(marksman, mradToRad(0.16));
  assert.deepEqual(ownErrorsFromCartridge(bench), {
    muzzleVelocitySD: 5, precisionMode: 'detailed',
    detailed: { benchR50: mradToRad(0.1), sightsR50: 0, shooterR50: marksman, positionH: 1, positionV: 1 }
  });
  assert.deepEqual(ownErrorsFromCartridge({ muzzleVelocitySD: 4, precision: { mode: 'combined', r50Rad: mradToRad(0.2) } }), {
    muzzleVelocitySD: 4, precisionMode: 'simplified', simplified: { value: mradToRad(0.2), convention: 'r50' }
  });
});

test('the engine and the target\'s own scoring: still air, no spin drift, aimed at the solved point, one sighting shot and a Master spotter', () => {
  const answer = rangeSolverHitProbability(args());
  const result = computeSpotterCorrected({
    nominalState: { ...base, losAngleRad: 0, windSpeed: 0, windAngleRad: Math.PI / 2, spinDriftMode: 'off', zeroForSpinDrift: false, zeroDonorBallistics: null },
    targetRange: 600, battleZeroRange: null, ownErrors: ownErrorsFromCartridge(bench), conditionErrors,
    sightingShotCount: 1, spotterMeasureRad: mradToRad(0.05)
  });
  assert.equal(answer.firstShot, total(fieldG.hitProbability(result.sighting.sdX, result.sighting.sdY, 0, 0)));
  assert.equal(answer.correctedShot, total(fieldG.hitProbability(result.corrected.sdX, result.corrected.sdY, 0, 0)));
  assert.deepEqual(answer.own, { sdX: result.sighting.ownSdX, sdY: result.sighting.ownSdY });
  assert.deepEqual(answer.condition, { sdX: result.sighting.conditionSdX, sdY: result.sighting.conditionSdY });
  // Which of the two is higher depends on own vs condition errors: the correction adds the sighting shot's own
  // error a second time, so with a Marksman's dispersion dominating here the corrected shot can come out lower.
  assert.ok(answer.firstShot > 0.3 && answer.firstShot < 1 && answer.correctedShot > 0.3 && answer.correctedShot < 1, JSON.stringify(answer));
  // The shot's own wind and spin drift are not inputs.
  assert.deepEqual(rangeSolverHitProbability(args({ nominalStateBase: { ...base, windSpeed: 0, spinDriftMode: 'off' } })), answer);
});

test('farther is harder; a user-sized target scores with its own size', () => {
  const near = rangeSolverHitProbability(args({ rangeM: 300 }));
  const far = rangeSolverHitProbability(args({ rangeM: 900 }));
  assert.ok(far.firstShot < near.firstShot);
  const small = rangeSolverHitProbability(args({ shape: { id: 'circle-gong', diameterM: 0.15 }, hitProbabilityFn: gong.hitProbability }));
  const large = rangeSolverHitProbability(args({ shape: { id: 'circle-gong', diameterM: 0.6 }, hitProbabilityFn: gong.hitProbability }));
  assert.ok(small.firstShot < large.firstShot, `${small.firstShot} < ${large.firstShot}`);
});

test('anything unsolvable is null', () => {
  assert.equal(rangeSolverHitProbability(args({ rangeM: 0 })), null);
  assert.equal(rangeSolverHitProbability(args({ hitProbabilityFn: null })), null);
  assert.equal(rangeSolverHitProbability(args({ hitProbabilityFn: () => [{ zoneId: 'x', probability: NaN }] })), null);
});
