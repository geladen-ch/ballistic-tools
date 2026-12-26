import test from 'node:test';
import assert from 'node:assert/strict';
import { computeImpact, integrate, resolveLaunchAngle, solveHorizontalZeroAngle } from '../src/engine/trajectory.js';
import { normalGravity, resolveEarthEffects, earthEffectsStatus, earthRotationInShotFrame, coriolisAcceleration, EARTH_ROTATION_RAD_S } from '../src/engine/earth-effects.js';
import { withFixedBore } from '../src/engine/truing-session.js';
import { GRAVITY } from '../src/engine/constants.js';
import { degToRad, radToMrad, inToM, grainToKg, linearToAngleAtRange } from '../src/quantity.js';

// .308 175 gr SMK, G7 0.243, 790 m/s: the load the effect sizes were first surveyed with.
const shot = {
  muzzleVelocity: 790, bc: 0.243, dragModel: 'G7',
  massKg: grainToKg(175), caliberM: inToM(0.308), lengthM: inToM(1.24), riflingTwistM: inToM(10), twistDirection: 'right',
  maxRange: 1000, rangeStep: 100, zeroRange: 100, sightHeightM: 0.05,
  windSpeed: 0, windAngleRad: degToRad(90),
  tempC: 15, pressurePa: 101325, altitudeM: 500, humidity: 0
};
const LAT = degToRad(47);
const mradAt = (m, rangeM) => radToMrad(linearToAngleAtRange(m, rangeM));

test('normal gravity: WGS84 values at the equator and pole, and standard gravity near 47° / 500 m', () => {
  assert.ok(Math.abs(normalGravity(0, 0) - 9.7803253359) < 1e-9);
  assert.ok(Math.abs(normalGravity(degToRad(90), 0) - 9.8321849379) < 1e-6);
  assert.ok(Math.abs(normalGravity(LAT, 500) - GRAVITY) / GRAVITY < 1e-4);
  // the free-air decrease: about 3.1 µm/s² per metre
  const perM = (normalGravity(LAT, 0) - normalGravity(LAT, 1000)) / 1000;
  assert.ok(perM > 3.0e-6 && perM < 3.2e-6, `free-air gradient ${perM}`);
});

test('switches off, or no latitude: standard gravity, no rotation', () => {
  assert.deepEqual(resolveEarthEffects({ latitudeRad: LAT }), { gravity: GRAVITY, omega: null });
  assert.deepEqual(resolveEarthEffects({ coriolisEnabled: true, localGravityEnabled: true }), { gravity: GRAVITY, omega: null });
  assert.deepEqual(resolveEarthEffects({ coriolisEnabled: true, localGravityEnabled: true, latitudeRad: NaN }), { gravity: GRAVITY, omega: null });
});

test('all switches off: results identical to a state without the new fields', () => {
  const plain = integrate(shot).points;
  const flagged = integrate({ ...shot, latitudeRad: LAT, azimuthRad: degToRad(90), coriolisEnabled: false, localGravityEnabled: false }).points;
  assert.deepEqual(flagged, plain);
});

test('Coriolis acceleration: right in the northern hemisphere, up firing east', () => {
  const north = earthRotationInShotFrame(LAT, 0);
  const a = coriolisAcceleration(north, 800, 0, 0);
  assert.ok(a.az < 0, 'drifts right (z is left)');
  assert.ok(Math.abs(a.ay) < 1e-12, 'firing north: no vertical part');
  const east = coriolisAcceleration(earthRotationInShotFrame(LAT, degToRad(90)), 800, 0, 0);
  assert.ok(east.ay > 0, 'firing east: up');
  assert.ok(Math.abs(east.ay - 2 * EARTH_ROTATION_RAD_S * Math.cos(LAT) * 800) < 1e-12);
  const west = coriolisAcceleration(earthRotationInShotFrame(LAT, degToRad(270)), 800, 0, 0);
  assert.ok(Math.abs(west.ay + east.ay) < 1e-12, 'firing west: the mirror image');
  const south = coriolisAcceleration(earthRotationInShotFrame(-LAT, 0), 800, 0, 0);
  assert.ok(south.az > 0, 'southern hemisphere: left');
});

test('Coriolis at 1000 m: about 0.09 mrad right; Eötvös about ±0.09 mrad east/west; zero unchanged', () => {
  const base = computeImpact(shot, 1000);
  const on = (azimuthRad) => computeImpact({ ...shot, coriolisEnabled: true, latitudeRad: LAT, azimuthRad }, 1000);
  const north = on(0), east = on(degToRad(90)), west = on(degToRad(270)), noAzimuth = on(null);
  const right = -mradAt(north.windageM - base.windageM, 1000);
  assert.ok(right > 0.085 && right < 0.10, `horizontal ${right} mrad`);
  // horizontal part needs no azimuth
  assert.ok(Math.abs(mradAt(noAzimuth.windageM - north.windageM, 1000)) < 0.002);
  assert.ok(Math.abs(mradAt(north.dropM - base.dropM, 1000)) < 0.002, 'firing north: no Eötvös');
  const up = mradAt(east.dropM - base.dropM, 1000);
  assert.ok(up > 0.08 && up < 0.095, `east ${up} mrad`);
  assert.ok(Math.abs(mradAt(west.dropM - base.dropM, 1000) + up) < 0.005, 'west mirrors east');
  // the zero is the rifle's, solved without the Earth's rotation
  const withCoriolis = { ...shot, coriolisEnabled: true, latitudeRad: LAT, azimuthRad: degToRad(90) };
  assert.equal(resolveLaunchAngle(withCoriolis), resolveLaunchAngle(shot));
  assert.equal(solveHorizontalZeroAngle({ ...withCoriolis, zeroForSpinDrift: true, spinDriftMode: 'litz' }),
    solveHorizontalZeroAngle({ ...shot, zeroForSpinDrift: true, spinDriftMode: 'litz' }));
  assert.equal(withFixedBore({ ...withCoriolis, windSpeed: 3 }).launchAngle, withFixedBore({ ...shot, windSpeed: 3 }).launchAngle);
});

test('Coriolis also applies in the 4-DOF mode', () => {
  const s = { ...shot, spinDriftMode: 'mccoy4dof' };
  const base = computeImpact(s, 1000);
  const east = computeImpact({ ...s, coriolisEnabled: true, latitudeRad: LAT, azimuthRad: degToRad(90) }, 1000);
  const right = -mradAt(east.windageM - base.windageM, 1000);
  const up = mradAt(east.dropM - base.dropM, 1000);
  assert.ok(right > 0.085 && right < 0.10, `horizontal ${right} mrad`);
  assert.ok(up > 0.08 && up < 0.095, `east ${up} mrad`);
});

test('local gravity: weaker at the equator than standard, so the shot lands higher', () => {
  const base = computeImpact(shot, 1000);
  const equator = computeImpact({ ...shot, localGravityEnabled: true, latitudeRad: 0, altitudeM: 0 }, 1000);
  const standardAtSeaLevel = computeImpact({ ...shot, altitudeM: 0 }, 1000);
  const up = mradAt(equator.dropM - standardAtSeaLevel.dropM, 1000);
  assert.ok(up > 0.02 && up < 0.06, `equator ${up} mrad`);
  // near 47° and 500 m local gravity is the standard value
  const here = computeImpact({ ...shot, localGravityEnabled: true, latitudeRad: LAT }, 1000);
  assert.ok(Math.abs(mradAt(here.dropM - base.dropM, 1000)) < 0.002);
});

test('status: off, unavailable without a latitude, horizontal only without an azimuth', () => {
  assert.deepEqual(earthEffectsStatus({}), { coriolis: 'off', localGravity: 'off' });
  assert.deepEqual(earthEffectsStatus({ coriolisEnabled: true, localGravityEnabled: true }), { coriolis: 'unavailable', localGravity: 'unavailable' });
  assert.deepEqual(earthEffectsStatus({ coriolisEnabled: true, localGravityEnabled: true, latitudeRad: LAT }), { coriolis: 'horizontalOnly', localGravity: 'included' });
  assert.equal(earthEffectsStatus({ coriolisEnabled: true, latitudeRad: LAT, azimuthRad: 0 }).coriolis, 'included');
});
