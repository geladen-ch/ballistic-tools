// The default target shape (Settings → Range Solver) — cookie-backed, on
// this device only — and the shape that applies to a location's target:
// its own, or the default when it has none this build can draw.
import { getCookie } from './cookies.js';
import { saveCookieState } from './versioned-cookie.js';
import { BUILT_IN_DEFAULT_TARGET_SHAPE, usableTargetShape } from './target-shape.js';

const COOKIE_NAME = 'ballistics_default_target_shape_v1';

export function getDefaultTargetShape() {
  let stored = null;
  try {
    stored = JSON.parse(getCookie(COOKIE_NAME));
  } catch {
    // malformed — treated as unset
  }
  return usableTargetShape(stored) || { ...BUILT_IN_DEFAULT_TARGET_SHAPE };
}

export function setDefaultTargetShape(shape) {
  const usable = usableTargetShape(shape);
  if (usable) saveCookieState(COOKIE_NAME, usable);
}

// `target`: a location's target, or null for a range entered by hand.
export function targetShapeOf(target) {
  return usableTargetShape(target?.shape) || getDefaultTargetShape();
}
