// The typical condition errors: the estimation errors the user usually
// shoots with, saved from Hit Probability's Condition errors panel ("Save
// typical") and used by the Range Solver's scope view for its hit
// probability. Cookie-backed, on this device only. Until saved, the
// built-in default: laser rangefinder, pocket thermometer and barometer,
// good wind estimation, static target.
//
// SI throughout (temperature error in °C):
// { distanceMedianError (fraction of range), tempMedianErrorC,
//   pressureMedianErrorPa, windMedianErrorMs,
//   movingTarget: { enabled, speedMs, speedMedianError (fraction) } }
import { getCookie } from './cookies.js';
import { saveCookieState } from './versioned-cookie.js';
import { FIELD_BOUNDS } from './units.js';
import { presetValue } from './hit-probability-presets.js';

const COOKIE_NAME = 'ballistics_typical_condition_errors_v1';

// Each stored value → the Hit Probability field it comes from, for its bounds.
const VALUE_FIELDS = Object.freeze({
  distanceMedianError: 'distanceMedianError',
  tempMedianErrorC: 'tempMedianError',
  pressureMedianErrorPa: 'pressureMedianError',
  windMedianErrorMs: 'windMedianError'
});
const MOVING_FIELDS = Object.freeze({
  speedMs: 'movingTargetSpeed',
  speedMedianError: 'movingTargetSpeedError'
});

export function builtInTypicalConditionErrors() {
  return {
    distanceMedianError: presetValue('distanceMedianError', 'laser'),
    tempMedianErrorC: presetValue('tempMedianError', 'pocketThermometer'),
    pressureMedianErrorPa: presetValue('pressureMedianError', 'pocketBarometer'),
    windMedianErrorMs: presetValue('windMedianError', 'good'),
    movingTarget: {
      enabled: false,
      speedMs: presetValue('movingTargetSpeed', 'static'),
      speedMedianError: presetValue('movingTargetSpeedError', 'good')
    }
  };
}

function inBounds(value, fieldId) {
  const { min, max } = FIELD_BOUNDS[fieldId];
  return Number.isFinite(value) && value >= min && value <= max;
}

// A clean copy of `stored`, or null when anything is missing or out of bounds.
export function usableTypicalConditionErrors(stored) {
  if (!stored || typeof stored !== 'object') return null;
  const moving = stored.movingTarget;
  if (!moving || typeof moving !== 'object' || typeof moving.enabled !== 'boolean') return null;
  const set = { movingTarget: { enabled: moving.enabled } };
  for (const [name, fieldId] of Object.entries(VALUE_FIELDS)) {
    if (!inBounds(stored[name], fieldId)) return null;
    set[name] = stored[name];
  }
  for (const [name, fieldId] of Object.entries(MOVING_FIELDS)) {
    if (!inBounds(moving[name], fieldId)) return null;
    set.movingTarget[name] = moving[name];
  }
  return set;
}

export function hasSavedTypicalConditionErrors() {
  return readStored() !== null;
}

function readStored() {
  try {
    return usableTypicalConditionErrors(JSON.parse(getCookie(COOKIE_NAME)));
  } catch {
    return null; // absent or malformed — treated as unset
  }
}

export function getTypicalConditionErrors() {
  return readStored() || builtInTypicalConditionErrors();
}

// Returns whether `set` was valid and saved.
export function setTypicalConditionErrors(set) {
  const usable = usableTypicalConditionErrors(set);
  if (usable) saveCookieState(COOKIE_NAME, usable);
  return !!usable;
}

// The `conditionErrors` the hit-probability engine takes (single-shot.js,
// spotter-corrected.js): a disabled moving target contributes nothing.
export function toEngineConditionErrors(set) {
  const { distanceMedianError, tempMedianErrorC, pressureMedianErrorPa, windMedianErrorMs, movingTarget } = set;
  return {
    distanceMedianError, tempMedianErrorC, pressureMedianErrorPa, windMedianErrorMs,
    movingTarget: movingTarget.enabled
      ? { speedMs: movingTarget.speedMs, speedMedianError: movingTarget.speedMedianError }
      : { speedMs: 0, speedMedianError: 0 }
  };
}
