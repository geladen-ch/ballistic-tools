import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './helpers/fake-dom.js';
import { degToRad, radToMrad, inToM, grainToKg, linearToAngleAtRange } from '../src/quantity.js';

installFakeDom();

const { integrate } = await import('../src/engine/trajectory.js');
const { integrateWithContributions, availableContributions } = await import('../src/engine/effect-contributions.js');
const { resolveSpinDrift, spinDriftM } = await import('../src/engine/spin-drift.js');
const { makeElement } = await import('./helpers/fake-dom.js');
const { initI18n } = await import('../src/i18n.js');
await initI18n('en');
const { removeCookie } = await import('../src/cookies.js');
const { setCoriolisEnabled } = await import('../src/earth-effects-prefs.js');
const { setSpinDriftMode } = await import('../src/spin-drift-prefs.js');
const { setDevicePosition, resetDevicePositionForTests } = await import('../src/device-position-state.js');
const { resetShotStateForTests } = await import('../src/shot-state.js');
const trajectoryView = await import('../src/views/trajectory-view.js');

const shot = {
  muzzleVelocity: 790, bc: 0.243, dragModel: 'G7',
  massKg: grainToKg(175), caliberM: inToM(0.308), lengthM: inToM(1.24), riflingTwistM: inToM(10), twistDirection: 'right',
  maxRange: 1000, rangeStep: 100, zeroRange: 100, sightHeightM: 0.05,
  windSpeed: 0, windAngleRad: degToRad(90), tempC: 15, pressurePa: 101325, altitudeM: 500, humidity: 0
};
const at1000 = (r) => r.points.find((p) => p.range === 1000);
const mrad = (m) => radToMrad(linearToAngleAtRange(m, 1000));

test('no optional effect: the plain trajectory, no contribution fields', () => {
  const r = integrateWithContributions(shot);
  assert.deepEqual(r.contributions, { spinDrift: false, coriolis: false, eotvos: false });
  assert.deepEqual(r.points, integrate(shot).points);
});

test('Coriolis with an azimuth: its horizontal and vertical shares; without one, the horizontal only', () => {
  const east = { ...shot, coriolisEnabled: true, latitudeRad: degToRad(47), azimuthRad: degToRad(90) };
  const r = integrateWithContributions(east);
  assert.deepEqual(r.contributions, { spinDrift: false, coriolis: true, eotvos: true });
  const p = at1000(r);
  assert.ok(-mrad(p.coriolisWindageM) > 0.085 && -mrad(p.coriolisWindageM) < 0.10, 'right');
  assert.ok(mrad(p.eotvosDropM) > 0.08 && mrad(p.eotvosDropM) < 0.095, 'high');
  assert.equal(p.windageM, integrate(east).points.find((q) => q.range === 1000).windageM, 'the shot itself is unchanged');
  const flat = at1000(integrateWithContributions({ ...east, azimuthRad: null }));
  assert.ok(Number.isFinite(flat.coriolisWindageM));
  assert.equal(flat.eotvosDropM, undefined);
});

test('spin drift (Litz): exactly the drift formula, without zeroing for it', () => {
  const s = { ...shot, spinDriftMode: 'litz' };
  const r = integrateWithContributions(s);
  assert.equal(r.contributions.spinDrift, true);
  const p = at1000(r);
  const expected = spinDriftM(resolveSpinDrift(s, s.muzzleVelocity), p.tof);
  assert.ok(Math.abs(p.spinDriftM - expected) < 1e-9);
  // no bullet length: no spin drift to show
  assert.equal(availableContributions({ ...s, lengthM: null }).spinDrift, false);
});

function chartOptions(container) {
  const find = (n) => (n.id === 'trajectoryChartColumn' ? n : (n.childNodes || []).map(find).find(Boolean));
  return find(container).childNodes.map((o) => o.attributes.value);
}

test('Trajectory offers each effect column only while it can be calculated', () => {
  resetShotStateForTests();
  resetDevicePositionForTests();
  removeCookie('ballistics_trajectory_state_v2');
  setCoriolisEnabled(true);
  setSpinDriftMode('off');
  let c = makeElement('main');
  let unmount = trajectoryView.mount(c);
  assert.ok(!chartOptions(c).includes('coriolis'), 'Coriolis on, but no latitude');
  unmount?.();
  setDevicePosition({ latRad: degToRad(47) });
  c = makeElement('main');
  unmount = trajectoryView.mount(c);
  const options = chartOptions(c);
  assert.ok(options.includes('coriolis'));
  assert.ok(!options.includes('eotvos'), 'no azimuth');
  assert.ok(!options.includes('spinDrift'), 'spin drift off');
  unmount?.();
  setCoriolisEnabled(false);
  resetDevicePositionForTests();
});
