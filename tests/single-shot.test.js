import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSingleShot } from '../src/engine/single-shot.js';

const nominalState = {
  muzzleVelocity: 840, bc: 0.475, dragModel: 'G1',
  sightHeightM: 0.05,
  windSpeed: 0, windAngle: 90,
  tempC: 15, pressurePa: 101325, altitudeM: 0, humidity: 0
};

const zeroOwnErrors = { muzzleVelocitySD: 0, precisionMode: 'detailed', detailed: { benchR50: 0, shooterR50: 0, positionH: 1, positionV: 1 } };
const zeroConditionErrors = { distanceMedianError: 0, tempMedianErrorC: 0, pressureMedianErrorPa: 0, windMedianErrorMs: 0, movingTarget: { speedMs: 0, speedMedianError: 0 } };

test('with every uncertainty source at zero, sdX/sdY are exactly zero and the offset is zero (default, no battle zero, no aim offset)', () => {
  const result = computeSingleShot({
    nominalState, targetRange: 500,
    ownErrors: zeroOwnErrors, conditionErrors: zeroConditionErrors
  });
  assert.equal(result.sdX, 0);
  assert.equal(result.sdY, 0);
  // solveZeroAngle's own root-finding tolerance is 1e-5 m = 1e-3 cm, so
  // "dialed in" only holds to that precision, not bit-for-bit zero.
  assert.ok(Math.abs(result.offsetX) < 1e-5);
  assert.ok(Math.abs(result.offsetY) < 1e-5, `expected ~0 vertical offset (dialed for target range), got ${result.offsetY}`);
});

test('a battle zero different from the target range produces a nonzero vertical offset, uncorrected', () => {
  const result = computeSingleShot({
    nominalState, targetRange: 500, battleZeroRange: 100,
    ownErrors: zeroOwnErrors, conditionErrors: zeroConditionErrors
  });
  assert.ok(result.offsetY < -0.1, `expected a substantial uncorrected drop offset, got ${result.offsetY}`);
});

test('aiming point offset passes straight through into offsetX/offsetY', () => {
  const result = computeSingleShot({
    nominalState, targetRange: 500,
    aimOffsetXM: 0.03, aimOffsetYM: -0.04,
    ownErrors: zeroOwnErrors, conditionErrors: zeroConditionErrors
  });
  assert.ok(Math.abs(result.offsetX - 0.03) < 1e-5);
  assert.ok(Math.abs(result.offsetY - (-0.04)) < 1e-5);
});

test('detailed precision mode: bench and shooter each contribute, shooter scaled by position multipliers', () => {
  const result = computeSingleShot({
    nominalState, targetRange: 500,
    ownErrors: {
      muzzleVelocitySD: 0, precisionMode: 'detailed',
      detailed: { benchR50: 0.00014, shooterR50: 0.00012, positionH: 2.4, positionV: 1.5 } // rifle, shooter and a kneeling-like position
    },
    conditionErrors: zeroConditionErrors
  });
  const ids = result.contributions.map((c) => c.id);
  assert.ok(ids.includes('benchPrecision'));
  assert.ok(ids.includes('shooterSkill'));
  const shooter = result.contributions.find((c) => c.id === 'shooterSkill');
  assert.ok(shooter.x > shooter.y, 'kneeling has a bigger horizontal than vertical multiplier, so x should exceed y');
  assert.ok(result.sdX > 0 && result.sdY > 0);
});

test('sights contribute their own isotropic row, not scaled by the position, in quadrature with the rest', () => {
  const run = (sightsR50, positionH, positionV) => computeSingleShot({
    nominalState, targetRange: 500,
    ownErrors: { muzzleVelocitySD: 0, precisionMode: 'detailed', detailed: { benchR50: 0.0001, sightsR50, shooterR50: 0.0002, positionH, positionV } },
    conditionErrors: zeroConditionErrors
  });
  assert.equal(run(0, 1, 1).contributions.some((c) => c.id === 'sights'), false, 'no sights row at zero');
  const prone = run(0.000103, 1, 1).contributions.find((c) => c.id === 'sights');
  const standing = run(0.000103, 3.2, 2.46).contributions.find((c) => c.id === 'sights');
  const expected = 0.000103 / 1.1774 * 500;
  assert.ok(Math.abs(prone.x - expected) < 1e-12 && Math.abs(prone.y - expected) < 1e-12);
  assert.deepEqual(standing, prone, 'the position does not scale the sights');
  const withSights = run(0.000103, 2.15, 1.55);
  const without = run(0, 2.15, 1.55);
  assert.ok(Math.abs(withSights.sdX - Math.hypot(without.sdX, expected)) < 1e-12);
  assert.ok(Math.abs(withSights.sdY - Math.hypot(without.sdY, expected)) < 1e-12);
});

test('simplified precision mode contributes exactly one source, equally to X and Y', () => {
  const result = computeSingleShot({
    nominalState, targetRange: 500,
    ownErrors: { muzzleVelocitySD: 0, precisionMode: 'simplified', simplified: { value: 0.0005, convention: 'r50' } },
    conditionErrors: zeroConditionErrors
  });
  assert.deepEqual(result.contributions.map((c) => c.id), ['combinedPrecision']);
  assert.ok(Math.abs(result.sdX - result.sdY) < 1e-9);
});

test('moving target only contributes when both speed and its error are set', () => {
  const withSpeedOnly = computeSingleShot({
    nominalState, targetRange: 500, ownErrors: zeroOwnErrors,
    conditionErrors: { ...zeroConditionErrors, movingTarget: { speedMs: 3, speedMedianError: 0 } }
  });
  assert.equal(withSpeedOnly.sdX, 0);

  const withBoth = computeSingleShot({
    nominalState, targetRange: 500, ownErrors: zeroOwnErrors,
    conditionErrors: { ...zeroConditionErrors, movingTarget: { speedMs: 3, speedMedianError: 0.1 } }
  });
  assert.ok(withBoth.sdX > 0);
  assert.ok(withBoth.contributions.some((c) => c.id === 'movingTarget'));
});
