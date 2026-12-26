import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './helpers/fake-dom.js';

installFakeDom();

const prefs = await import('../src/earth-effects-prefs.js');
const { setCookie, removeCookie } = await import('../src/cookies.js');

test.beforeEach(() => {
  removeCookie('ballistics_coriolis_enabled_v1');
  removeCookie('ballistics_local_gravity_enabled_v1');
});

test('both switches default to off', () => {
  assert.deepEqual(prefs.earthEffectsSwitches(), { coriolisEnabled: false, localGravityEnabled: false });
});

test('each switch persists on its own', () => {
  prefs.setCoriolisEnabled(true);
  assert.deepEqual(prefs.earthEffectsSwitches(), { coriolisEnabled: true, localGravityEnabled: false });
  prefs.setLocalGravityEnabled(true);
  prefs.setCoriolisEnabled(false);
  assert.deepEqual(prefs.earthEffectsSwitches(), { coriolisEnabled: false, localGravityEnabled: true });
});

test('a tampered cookie reads as off', () => {
  setCookie('ballistics_coriolis_enabled_v1', 'yes');
  assert.equal(prefs.isCoriolisEnabled(), false);
});
