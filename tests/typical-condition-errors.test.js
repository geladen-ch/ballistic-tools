import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './helpers/fake-dom.js';

installFakeDom();

const { removeCookie, setCookie } = await import('../src/cookies.js');
const {
  builtInTypicalConditionErrors, getTypicalConditionErrors, setTypicalConditionErrors, hasSavedTypicalConditionErrors,
  usableTypicalConditionErrors, toEngineConditionErrors
} = await import('../src/typical-condition-errors.js');
const { presetValue } = await import('../src/hit-probability-presets.js');

const COOKIE = 'ballistics_typical_condition_errors_v1';

test.beforeEach(() => removeCookie(COOKIE));

test('until saved: laser, pocket thermometer and barometer, good wind, static target', () => {
  assert.equal(hasSavedTypicalConditionErrors(), false);
  const set = getTypicalConditionErrors();
  assert.deepEqual(set, builtInTypicalConditionErrors());
  assert.equal(set.distanceMedianError, presetValue('distanceMedianError', 'laser'));
  assert.equal(set.tempMedianErrorC, presetValue('tempMedianError', 'pocketThermometer'));
  assert.equal(set.pressureMedianErrorPa, presetValue('pressureMedianError', 'pocketBarometer'));
  assert.equal(set.windMedianErrorMs, presetValue('windMedianError', 'good'));
  assert.equal(set.movingTarget.enabled, false);
  assert.ok(Math.abs(set.pressureMedianErrorPa - 200) < 1e-9, 'SI: 2 hPa is 200 Pa');
  assert.ok(Math.abs(set.distanceMedianError - 0.0014) < 1e-12, 'SI: 0.14 % is a fraction');
});

test('a saved set round-trips, and only its own fields are kept', () => {
  const set = {
    distanceMedianError: 0.04, tempMedianErrorC: 5, pressureMedianErrorPa: 700, windMedianErrorMs: 1,
    movingTarget: { enabled: true, speedMs: 1.5, speedMedianError: 0.2 }, stray: 1
  };
  assert.equal(setTypicalConditionErrors(set), true);
  assert.equal(hasSavedTypicalConditionErrors(), true);
  const { stray, ...expected } = set;
  assert.deepEqual(getTypicalConditionErrors(), expected);
});

test('an invalid set is not saved; a damaged or out-of-bounds cookie reads as unset', () => {
  const good = builtInTypicalConditionErrors();
  assert.equal(setTypicalConditionErrors({ ...good, windMedianErrorMs: null }), false);
  assert.equal(setTypicalConditionErrors({ ...good, pressureMedianErrorPa: 1e6 }), false);
  assert.equal(setTypicalConditionErrors({ ...good, movingTarget: { speedMs: 1, speedMedianError: 0.1 } }), false, 'enabled missing');
  assert.equal(hasSavedTypicalConditionErrors(), false);
  setCookie(COOKIE, '{not json');
  assert.deepEqual(getTypicalConditionErrors(), good);
  setCookie(COOKIE, JSON.stringify({ ...good, tempMedianErrorC: -1 }));
  assert.deepEqual(getTypicalConditionErrors(), good);
  assert.equal(usableTypicalConditionErrors(null), null);
});

test('the engine\'s condition errors: a disabled moving target contributes nothing', () => {
  const set = { ...builtInTypicalConditionErrors(), movingTarget: { enabled: false, speedMs: 3, speedMedianError: 0.2 } };
  assert.deepEqual(toEngineConditionErrors(set).movingTarget, { speedMs: 0, speedMedianError: 0 });
  set.movingTarget.enabled = true;
  assert.deepEqual(toEngineConditionErrors(set).movingTarget, { speedMs: 3, speedMedianError: 0.2 });
  const { distanceMedianError, tempMedianErrorC, pressureMedianErrorPa, windMedianErrorMs } = toEngineConditionErrors(set);
  assert.deepEqual({ distanceMedianError, tempMedianErrorC, pressureMedianErrorPa, windMedianErrorMs }, {
    distanceMedianError: set.distanceMedianError, tempMedianErrorC: set.tempMedianErrorC,
    pressureMedianErrorPa: set.pressureMedianErrorPa, windMedianErrorMs: set.windMedianErrorMs
  });
});
