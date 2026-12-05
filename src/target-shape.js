// A target's shape as it is stored, on a location's target and as the
// default (default-target-prefs.js): one of the built-in targets
// (targets/target-catalog.js) by id, with the size, in metres, of the two
// the user sizes — { id: 'ch-campagne-g' }, { id: 'circle-gong', diameterM }
// or { id: 'rect-plate', widthM, heightM }.
import { TARGET_IDS } from './targets/target-catalog.js';

// The sizes a user-sizeable target takes: stored name → its field
// (units.js's FIELD_UNITS and FIELD_BOUNDS).
export const TARGET_SIZE_FIELDS = Object.freeze({
  'circle-gong': Object.freeze({ diameterM: 'circleGongDiameter' }),
  'rect-plate': Object.freeze({ widthM: 'rectPlateWidth', heightM: 'rectPlateHeight' })
});

// The Swiss field-shooting torso.
export const BUILT_IN_DEFAULT_TARGET_SHAPE = Object.freeze({ id: 'ch-campagne-g' });

// A stored shape with only the fields that belong to it, or null for
// anything that can't be drawn: no shape, a target this build doesn't have,
// or a missing or senseless size.
export function usableTargetShape(stored) {
  if (!stored || typeof stored !== 'object' || !TARGET_IDS.includes(stored.id)) return null;
  const shape = { id: stored.id };
  for (const name of Object.keys(TARGET_SIZE_FIELDS[stored.id] || {})) {
    if (!(Number.isFinite(stored[name]) && stored[name] > 0)) return null;
    shape[name] = stored[name];
  }
  return shape;
}
