// Shared "presets dropdown + editable unitField" pairing, split out of
// hit-probability-view.js so the Truing Session tool can resolve a
// cartridge's rifle precision (R50) and muzzle-velocity SD the exact same
// way Hit Probability already does — a "This rig" option, auto-selected
// when the Arsenal
// record has a value, else a stated, named, editable preset — rather than
// re-implementing ~150 lines of working, tested UI logic a second time.
//
// Generic over the preset list/default key/label prefix/persistence
// callbacks, so hit-probability-view.js keeps its own thin wrapper (same
// call sites as before, only the two mechanics below moved out from under
// it) while Truing Session supplies its own persistence (backed by
// truing-session-state.js) and label prefix.
import { el } from '../dom.js';
import { unitField } from './unit-field.js';

// The custom and rig keys live in preset-keys.js (see there); re-exported here for the field's own callers.
import { CUSTOM_PRESET_KEY, RIG_PRESET_KEY } from './preset-keys.js';
import { mradToRad } from '../quantity.js';
export { CUSTOM_PRESET_KEY, RIG_PRESET_KEY };

// The preset ladders both Hit Probability and Truing Session need —
// see hit-probability-view.js's own (larger, tool-specific) PRESETS object
// for the rest, which stays local to that file. Each preset's `key` is
// also its translation key under hitProbability.presetLabels — reused
// here rather than renamed, since the labels ("This rig", "Good reload",
// ...) describe the same real-world scenarios regardless of which tool is
// asking, and renaming would mean re-touching all five locale files for
// no functional gain.
export const BENCH_PRECISION_PRESETS = [
  { key: 'benchrest', value: mradToRad(0.03) }, { key: 'supermatch', value: mradToRad(0.06) }, { key: 'sniper', value: mradToRad(0.09) },
  { key: 'chOrd', value: mradToRad(0.115) }, { key: 'dmr', value: mradToRad(0.14) }, { key: 'svd', value: mradToRad(0.20) },
  { key: 'rpk74', value: mradToRad(0.29) }, { key: 'm4m16', value: mradToRad(0.32) }, { key: 'ak74', value: mradToRad(0.39) },
  { key: 'akmAk47', value: mradToRad(0.53) },
  // the PKT's (on a fixed mount) and the PKM's values for their per-round scatter in a burst (derived from the Soviet
  // firing tables for the Hit Probability tool's full-auto scenario), not single-shot bench figures
  { key: 'pktBurst', value: mradToRad(0.69) },
  // the PKM's value for its per-round scatter in a burst (derived from the Soviet firing tables for the Hit Probability
  // tool's full-auto scenario), not a single-shot bench figure
  { key: 'pkmBurst', value: mradToRad(1.15) }
];
export const DEFAULT_BENCH_PRECISION_PRESET_KEY = 'chOrd';

// The sights' own aiming error as an angular R50 (rad, quoted in mrad): added in quadrature to the rifle's bench
// precision, and -- unlike shooter skill -- not scaled by the shooting position.
export const SIGHTS_PRESETS = [
  { key: 'ironOpen', value: mradToRad(0.103) }, { key: 'ironDiopter', value: mradToRad(0.082) },
  { key: 'opticsLow', value: mradToRad(0.041) }, { key: 'opticsHigh', value: 0 }
];
export const DEFAULT_SIGHTS_PRESET_KEY = 'opticsHigh';

// Shooter skill as an angular R50 (rad, quoted in mrad), on top of the rifle's own bench precision.
export const SHOOTER_SKILL_PRESETS = [
  { key: 'robot', value: 0 }, { key: 'elite', value: mradToRad(0.07) }, { key: 'marksman', value: mradToRad(0.16) },
  { key: 'proficient', value: mradToRad(0.27) }, { key: 'novice', value: mradToRad(0.60) }
];
export const DEFAULT_SHOOTER_SKILL_PRESET_KEY = 'marksman';

export const MUZZLE_VELOCITY_SD_PRESETS = [
  { key: 'manicReload', value: 2 }, { key: 'goodReload', value: 3 }, { key: 'factoryPremium', value: 4 },
  { key: 'factoryMatch', value: 5 }, { key: 'factoryTraining', value: 7 }, { key: 'surplus', value: 9 }
];
export const DEFAULT_MUZZLE_VELOCITY_SD_PRESET_KEY = 'factoryMatch';

// `getRigValue`, if given, resolves RIG_PRESET_KEY's own current value —
// looked up live rather than baked in at select-creation time, since the
// active cartridge (and so this value) can change after the select
// already exists; see presetUnitField()'s own setRigValue() below, the
// only thing that ever actually adds the option this handles.
export function presetSelect({ presetList, labelPrefix, initialKey, onPick, getRigValue }) {
  const options = presetList.map((p) => el('option', { value: p.key, i18n: `${labelPrefix}${p.key}` }));
  options.push(el('option', { value: CUSTOM_PRESET_KEY, disabled: true, i18n: `${labelPrefix}custom` }));
  const select = el('select', {}, options);
  select.value = initialKey;
  select.addEventListener('change', () => {
    if (select.value === CUSTOM_PRESET_KEY) return;
    if (select.value === RIG_PRESET_KEY) { onPick(getRigValue()); return; }
    onPick(presetList.find((p) => p.key === select.value).value);
  });
  return select;
}

// The preset key a stored pick shows as: the stored number wins over the stored key. A ladder's values can change
// between builds (a preset renamed, removed or re-valued), so a stored key whose preset no longer holds the stored
// number is matched again by value -- the preset with exactly that number, else Custom. The rig and Custom keys
// carry no ladder value and are kept as they are.
export function resolveStoredPresetKey(presetList, storedKey, storedValue) {
  if (storedKey === CUSTOM_PRESET_KEY || storedKey === RIG_PRESET_KEY) return storedKey;
  const sameValue = (a, b) => Math.abs(a - b) <= 1e-12 * Math.max(Math.abs(a), Math.abs(b));
  const stored = presetList.find((p) => p.key === storedKey);
  if (stored && sameValue(stored.value, storedValue)) return storedKey;
  const byValue = presetList.find((p) => sameValue(p.value, storedValue));
  return byValue ? byValue.key : CUSTOM_PRESET_KEY;
}

// A unitField() paired with a presets <select> that pre-fills it (still
// freely editable afterward). Reuses unitField's own unit-conversion logic
// via its `before` slot rather than duplicating it. Typing a value by hand
// (as opposed to picking a preset, which sets the field programmatically
// and so never fires unitField's own onInput) flips the select to
// "Custom" — both live in the same handler so there's no ordering
// question between "mark custom" and "persist" running on the same
// keystroke.
//
// `getPersisted(key, defaultValue)`/`setPersisted(patch)` are the
// caller's own persistence — hit-probability-view.js's cookie-backed
// panelState, or Truing Session's own truing-session-state.js — so this
// module has no opinion on where a value is remembered, only on the
// preset/custom/rig mechanics themselves.
export function presetUnitField({ id, presetList, defaultKey, labelPrefix, max, step, onInput, getPersisted, setPersisted }) {
  let field;
  // The active cartridge's own value for this field, and the <option> that
  // exposes it (only present while such a value exists) — both owned by
  // setRigValue() below, the only thing that ever touches either.
  let rigValue = null;
  let rigOption = null;
  const defaultValue = presetList.find((p) => p.key === defaultKey).value;
  const initialValue = getPersisted(id, defaultValue);
  const initialKey = resolveStoredPresetKey(presetList, getPersisted(id + 'Preset', defaultKey), initialValue);
  if (initialKey !== getPersisted(id + 'Preset', defaultKey)) setPersisted({ [id + 'Preset']: initialKey });
  const select = presetSelect({
    presetList, labelPrefix, initialKey,
    onPick: (value) => {
      field.setEngineValue(value);
      setPersisted({ [id]: value, [id + 'Preset']: select.value });
      onInput();
    },
    getRigValue: () => rigValue
  });
  field = unitField({
    id, min: 0, max, step, value: initialValue, before: select,
    onInput: () => {
      select.value = CUSTOM_PRESET_KEY;
      setPersisted({ [id]: field.getEngineValue(), [id + 'Preset']: CUSTOM_PRESET_KEY });
      onInput();
    }
  });

  // Called whenever the active rifle+cartridge selection changes —
  // `value` is the cartridge's own value for this field (engine units),
  // or null once it no longer specifies one (a different cartridge, or
  // "Other"/no rifle). `autoSelect` additionally picks it right now, the
  // "default to specified values" behavior; a caller that only wants to
  // keep the *option* available without forcing a selection omits it.
  // Typing a value by hand still flips back to Custom exactly the way it
  // already does for any other preset — no special-casing needed there.
  field.setRigValue = function setRigValue(value, { autoSelect = false } = {}) {
    rigValue = value;
    if (value == null) {
      if (rigOption) { rigOption.remove(); rigOption = null; }
      if (select.value === RIG_PRESET_KEY) {
        select.value = defaultKey;
        field.setEngineValue(defaultValue);
        setPersisted({ [id]: defaultValue, [id + 'Preset']: defaultKey });
      }
      return;
    }
    if (!rigOption) {
      rigOption = el('option', { value: RIG_PRESET_KEY, i18n: `${labelPrefix}thisRig` });
      select.insertBefore(rigOption, select.querySelector(`option[value="${CUSTOM_PRESET_KEY}"]`));
    }
    if (autoSelect) {
      select.value = RIG_PRESET_KEY;
      field.setEngineValue(value);
      setPersisted({ [id]: value, [id + 'Preset']: RIG_PRESET_KEY });
    }
  };

  // Sets the field to `value` (engine units) as if the user had chosen it:
  // the select shows the preset with exactly that value (`preferredKey`'s,
  // when several share it), else Custom, and both are persisted. Does not
  // call onInput; the caller recomputes once it has applied everything else.
  field.setValue = function setValue(value, preferredKey) {
    const preset = presetList.find((p) => p.key === preferredKey && p.value === value) || presetList.find((p) => p.value === value);
    select.value = preset ? preset.key : CUSTOM_PRESET_KEY;
    field.setEngineValue(value);
    setPersisted({ [id]: value, [id + 'Preset']: select.value });
  };

  return field;
}
