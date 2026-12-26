import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, fireEvent } from './helpers/fake-dom.js';
import { degToRad } from '../src/quantity.js';

installFakeDom();

const { initI18n } = await import('../src/i18n.js');
await initI18n('en');
const { setCookie, removeCookie } = await import('../src/cookies.js');
const { reloadOnlineWeatherPrefsForTests } = await import('../src/online-weather-prefs.js');
const { setWeatherRuntimeForTests } = await import('../src/weather/runtime.js');
const { createAvailability } = await import('../src/weather/availability.js');
const { createMemoryCache } = await import('../src/weather/cache.js');
const { resetDevicePositionForTests, getDevicePosition } = await import('../src/device-position-state.js');
const { setCoriolisEnabled, setLocalGravityEnabled } = await import('../src/earth-effects-prefs.js');
const { atmosphereSection } = await import('../src/ui/sections/atmosphere-section.js');

const all = (node, pick, out = []) => { if (pick(node)) out.push(node); for (const c of node.childNodes || []) all(c, pick, out); return out; };
const byId = (root, id) => all(root, (n) => n.id === id);
const byClass = (root, cls) => all(root, (n) => (n.className || '').split(' ').includes(cls));
const shown = (node) => !!node && !node.hidden && node.style?.display !== 'none';

function onlineWeather(on) {
  setCookie('ballistics_online_weather_v1', JSON.stringify({ enabled: on }));
  reloadOnlineWeatherPrefsForTests();
  const probe = async () => ({ state: 'available' });
  setWeatherRuntimeForTests({ net: { getJSON: async () => { throw new Error('offline'); }, getText: async () => '', probe }, cache: createMemoryCache(), availability: createAvailability({ probe }) });
}

test.beforeEach(() => {
  resetDevicePositionForTests();
  removeCookie('ballistics_coriolis_enabled_v1');
  removeCookie('ballistics_local_gravity_enabled_v1');
  onlineWeather(false);
});
test.after(() => setWeatherRuntimeForTests(null));

test('online weather off and an Earth effect on: the position boxes and Use GPS, writing the device position', () => {
  setCoriolisEnabled(true);
  const { node } = atmosphereSection({ onlineWeather: {}, onInput: () => {} });
  assert.equal(byClass(node, 'earth-position-block').length, 1);
  assert.equal(byId(node, 'latitudeRad').length, 1);
  assert.equal(byId(node, 'longitudeRad').length, 1);
  assert.equal(byId(node, 'deviceAltitudeM').length, 0, 'no altitude box: the atmosphere has its own');
  assert.ok(all(node, (n) => n.tagName === 'BUTTON' && /GPS/.test(n.textContent || '')).length === 1);
  const lat = byId(node, 'latitudeRad')[0];
  lat.value = '46.5';
  fireEvent(lat, 'input');
  assert.ok(Math.abs(getDevicePosition().latRad - degToRad(46.5)) < 1e-12);
});

test('no Earth effect on, or a location with its own latitude: no position boxes', () => {
  assert.equal(byClass(atmosphereSection({ onlineWeather: {}, onInput: () => {} }).node, 'earth-position-block').length, 0);
  setLocalGravityEnabled(true);
  const locationSource = { getLocation: () => ({ name: 'A', latitudeRad: degToRad(47), longitudeRad: degToRad(8), targets: [] }), saveCoordinates() {} };
  assert.equal(byClass(atmosphereSection({ onlineWeather: { locationSource }, onInput: () => {} }).node, 'earth-position-block').length, 0);
  // tools without the weather slot never get them
  assert.equal(byClass(atmosphereSection({ onInput: () => {} }).node, 'earth-position-block').length, 0);
});

test('online weather on: only the weather block\'s position boxes, never a second set', () => {
  setCoriolisEnabled(true);
  setLocalGravityEnabled(true);
  onlineWeather(true);
  const { node } = atmosphereSection({ onlineWeather: {}, onInput: () => {} });
  assert.equal(byClass(node, 'earth-position-block').length, 0);
  const lats = byId(node, 'latitudeRad');
  assert.equal(lats.length, 1);
  assert.ok(shown(byClass(node, 'weather-block')[0]));
});

test('a caller that shows the block on its own (Trajectory) gets none inside the atmosphere section', async () => {
  const { earthPositionShown } = await import('../src/ui/earth-position-block.js');
  setCoriolisEnabled(true);
  assert.equal(earthPositionShown(), true);
  const { node } = atmosphereSection({ onlineWeather: {}, earthPosition: false, onInput: () => {} });
  assert.equal(byClass(node, 'earth-position-block').length, 0);
  onlineWeather(true);
  assert.equal(earthPositionShown(), false, 'the weather block\'s own boxes serve');
});
