import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './helpers/fake-dom.js';
import { degToRad, radToDeg, inToM, grainToKg } from '../src/quantity.js';

installFakeDom();

const { compassHeadingRad, windowStats } = await import('../src/ui/angle-meter/clinometer.js');
const { leafFloor, manualFieldHeight } = await import('../src/ui/range-solver/fire-layout.js');
const { shotPosition, shotLatitudeRad } = await import('../src/shot-position.js');
const { setDevicePosition, resetDevicePositionForTests } = await import('../src/device-position-state.js');
const { sessionTargets, withTargetAzimuth } = await import('../src/ui/truing-session/session-model.js');
const { withConditions, comeUpMrad } = await import('../src/engine/truing-session.js');
const { targetAzimuthRad } = await import('../src/location-library.js');

test('compass: a north-referenced alpha gives the camera bearing; a relative one gives none', () => {
  // upright in portrait (beta 90°, gamma 0): the camera looks horizontally, at 360° − alpha
  const az = compassHeadingRad({ alpha: 30, beta: 90, gamma: 0, absolute: true });
  assert.ok(Math.abs(radToDeg(az) - 330) < 1e-9);
  // iOS: webkitCompassHeading is the bearing itself
  const ios = compassHeadingRad({ alpha: 123, beta: 90, gamma: 0, webkitCompassHeading: 274 });
  assert.ok(Math.abs(radToDeg(ios) - 274) < 1e-9);
  // plain deviceorientation on Chromium: alpha has an arbitrary zero
  assert.equal(compassHeadingRad({ alpha: 30, beta: 90, gamma: 0 }), null);
  assert.equal(compassHeadingRad({ alpha: 30, beta: 90, gamma: 0, absolute: false }), null);
});

test('window statistics: the compass mean wraps across north, and is null unless every reading had one', () => {
  const s = (compassRad) => ({ tMs: 0, elevationRad: 0, rollRad: 0, headingRad: null, compassRad });
  const across = windowStats([s(degToRad(358)), s(degToRad(4))]);
  assert.ok(Math.abs(radToDeg(across.meanCompassRad) - 1) < 1e-9);
  assert.ok(across.meanCompassRad >= 0);
  assert.equal(windowStats([s(degToRad(10)), s(null)]).meanCompassRad, null);
});

test('Fire! pane: the azimuth row adds one field height to the manual cell, in every form', () => {
  const base = { paneWidth: 400, vmin: 400, pictureIcon: false, ignoreLos: false };
  const extra = 8 + manualFieldHeight(400);
  for (const node of [{ id: 'manual' }, { id: 'manual', narrow: true }, { id: 'manual', oneRow: true }]) {
    const off = leafFloor(node, base);
    const on = leafFloor(node, { ...base, azimuth: true });
    assert.equal(on.h - off.h, extra, JSON.stringify(node));
    assert.equal(on.w, off.w);
  }
});

test('shot position: the location when it has coordinates, else the device position, else null', () => {
  resetDevicePositionForTests();
  assert.equal(shotPosition(null), null);
  assert.equal(shotLatitudeRad({ latitudeRad: null }), null);
  setDevicePosition({ latRad: degToRad(46), lonRad: degToRad(7), altitudeM: 500 });
  assert.deepEqual(shotPosition(null), { latitudeRad: degToRad(46), longitudeRad: degToRad(7), altitudeM: 500 });
  const loc = { latitudeRad: degToRad(47.5), longitudeRad: degToRad(8.5), altitudeM: null };
  assert.deepEqual(shotPosition(loc), { latitudeRad: degToRad(47.5), longitudeRad: degToRad(8.5), altitudeM: 0 });
  // the latitude needs no longitude; a full position (for the true-north correction) does
  assert.equal(shotLatitudeRad({ latitudeRad: degToRad(47.5) }), degToRad(47.5));
  assert.deepEqual(shotPosition({ latitudeRad: degToRad(47.5) }), { latitudeRad: degToRad(46), longitudeRad: degToRad(7), altitudeM: 500 });
  resetDevicePositionForTests();
  setDevicePosition({ latRad: degToRad(45) });
  assert.equal(shotLatitudeRad(null), degToRad(45));
  assert.equal(shotPosition(null), null);
  resetDevicePositionForTests();
});

test('a target without a direction dials as north', () => {
  assert.equal(targetAzimuthRad({}), 0);
  assert.equal(targetAzimuthRad({ azimuthRad: 1.5 }), 1.5);
});

test('Truing: a target direction from the location or a session correction, only into Coriolis states', () => {
  const location = { targets: [{ id: 'a', rangeM: 300, losAngleDeg: 0, azimuthRad: 1 }, { id: 'b', rangeM: 500, losAngleDeg: 2 }] };
  const [a, b] = sessionTargets({ location, targetOverrides: { b: { azimuthRad: 2 } } });
  assert.equal(a.azimuthRad, 1);
  assert.equal(b.azimuthRad, 2);
  const [, plain] = sessionTargets({ location });
  assert.equal(plain.azimuthRad, null);
  assert.equal(withTargetAzimuth({ tempC: 10 }, { coriolisEnabled: false }, a).azimuthRad, undefined);
  assert.deepEqual(withTargetAzimuth({ tempC: 10 }, { coriolisEnabled: true }, a), { tempC: 10, azimuthRad: 1 });
  assert.deepEqual(withTargetAzimuth(null, { coriolisEnabled: true }, a), { azimuthRad: 1 });
  assert.equal(withTargetAzimuth(null, { coriolisEnabled: true }, plain), null);
});

test('Truing: firing east raises the come-up prediction by the Eötvös angle; the zero stays put', () => {
  const state = {
    muzzleVelocity: 790, bc: 0.243, dragModel: 'G7', massKg: grainToKg(175), caliberM: inToM(0.308), lengthM: inToM(1.24),
    riflingTwistM: inToM(10), zeroRange: 100, sightHeightM: 0.05, tempC: 15, pressurePa: 101325, altitudeM: 500, humidity: 0,
    windSpeed: 0, windAngleRad: degToRad(90), coriolisEnabled: true, latitudeRad: degToRad(47)
  };
  const north = comeUpMrad(withConditions(state, { azimuthRad: 0 }), 1000);
  const east = comeUpMrad(withConditions(state, { azimuthRad: degToRad(90) }), 1000);
  const off = comeUpMrad({ ...state, coriolisEnabled: false }, 1000);
  // east lands high, so it needs less come-up
  assert.ok(north - east > 0.08 && north - east < 0.095, `${north - east} mrad`);
  assert.ok(Math.abs(north - off) < 0.002, 'firing north: no vertical part');
});
