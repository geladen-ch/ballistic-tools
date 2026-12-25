// The inputs of Hit Probability's "Full auto" scenario: the dispersion pattern of the weapon (and, for a custom
// pattern, its bench precision, burst factor, climb and climb direction), the shooter's class, and the burst
// length. The shooting position is the tool's general Position choice (see rifle-precision-inputs.js), read by the
// caller; muzzle-velocity SD is the Parameters tab's own field.
//
// Persistence is the caller's, the same way riflePrecisionInputs() takes it.
import { el } from '../dom.js';
import { i18nSpan, applyI18nText, t } from '../i18n.js';
import { FIELD_BOUNDS } from '../units.js';
import { mradToRad } from '../quantity.js';
import { presetUnitField, BENCH_PRECISION_PRESETS } from './precision-preset-field.js';
import {
  FULL_AUTO_PATTERN_KEYS, FULL_AUTO_CUSTOM_PATTERN_KEY, DEFAULT_FULL_AUTO_PATTERN_KEY,
  SHOOTER_CLASSES, DEFAULT_SHOOTER_CLASS, BURST_LENGTH_KEYS, DEFAULT_BURST_LENGTH_KEY,
  FULL_AUTO_BURST_FACTOR_PRESETS, FULL_AUTO_CLIMB_PRESETS, CLIMB_DIRECTION_KEYS, patternClimbDirection,
  patternBenchR50Rad, patternBurstFactor, patternClimbRad, patternMounted, isImplausiblyPreciseBench
} from '../full-auto-presets.js';

const LABEL_PREFIX = 'hitProbability.presetLabels.';

// `getPersisted(key, default)` / `setPersisted(patch)`: the caller's persistence. `onInput`: called after every
// change that alters the resolved burst.
export function fullAutoInputs({ getPersisted, setPersisted, onInput }) {
  const labelled = (labelKey, control) => el('div', { class: 'field' }, [el('label', {}, [i18nSpan(labelKey)]), control]);
  const select = (id, keys, labelKeyOf, initial, onChange) => {
    const node = el('select', { id }, keys.map((key) => el('option', { value: key, i18n: labelKeyOf(key) })));
    node.value = initial;
    node.addEventListener('change', () => onChange(node.value));
    return node;
  };

  // ---- Dispersion pattern ----
  const initialPattern = getPersisted('fullAutoPattern', DEFAULT_FULL_AUTO_PATTERN_KEY);
  let lastPattern = getPersisted('fullAutoLastPattern', FULL_AUTO_PATTERN_KEYS.includes(initialPattern) ? initialPattern : DEFAULT_FULL_AUTO_PATTERN_KEY);
  const patternSelect = select('fullAutoPattern', [...FULL_AUTO_PATTERN_KEYS, FULL_AUTO_CUSTOM_PATTERN_KEY],
    (key) => `${LABEL_PREFIX}${key}`, initialPattern, (value) => {
      setPersisted({ fullAutoPattern: value });
      if (value !== FULL_AUTO_CUSTOM_PATTERN_KEY) {
        lastPattern = value;
        setPersisted({ fullAutoLastPattern: value });
        prefillCustomFrom(value);
      }
      applyVisibility();
      onInput();
    });
  const patternHint = el('p', { class: 'hint' });

  // ---- Custom values: bench precision, burst factor, climb, climb direction ----
  const field = (id, presetList, defaultKey, max, step) => presetUnitField({
    id, presetList, defaultKey, labelPrefix: LABEL_PREFIX, max, step, onInput, getPersisted, setPersisted
  });
  const benchField = field('fullAutoBench', BENCH_PRECISION_PRESETS, 'ak74', FIELD_BOUNDS.fullAutoBench.max, mradToRad(0.01));
  const benchHint = el('p', { class: 'hint', i18n: 'hitProbability.fullAutoBenchHint' });
  const burstFactorField = field('fullAutoBurstFactor', FULL_AUTO_BURST_FACTOR_PRESETS, DEFAULT_FULL_AUTO_PATTERN_KEY, FIELD_BOUNDS.fullAutoBurstFactor.max, 0.05);
  // A plain ratio has no unit group (and no unit suffix of its own): its "×" goes where the others' unit goes, at
  // the end of the field's label (its first child).
  burstFactorField.node.firstChild.appendChild(document.createTextNode(' (×)'));
  const burstFactorHint = el('p', { class: 'hint', i18n: 'hitProbability.fullAutoBurstFactorHint' });
  const climbField = field('fullAutoClimb', FULL_AUTO_CLIMB_PRESETS, DEFAULT_FULL_AUTO_PATTERN_KEY, FIELD_BOUNDS.fullAutoClimb.max, mradToRad(0.05));
  const climbHint = el('p', { class: 'hint', i18n: 'hitProbability.fullAutoClimbHint' });
  const climbDirectionSelect = select('fullAutoClimbDirection', CLIMB_DIRECTION_KEYS, (key) => `hitProbability.fullAutoClimbDirection.${key}`,
    getPersisted('fullAutoClimbDirection', patternClimbDirection(lastPattern)), (value) => { setPersisted({ fullAutoClimbDirection: value }); onInput(); });
  const benchWarning = el('p', { class: 'hint', i18n: 'hitProbability.fullAutoBenchWarning' });
  // A machine gun on a fixed mount: no shooter class, position or aiming term (see resolveBurstDispersion).
  const mountedCheckbox = el('input', { type: 'checkbox', id: 'fullAutoMounted' });
  mountedCheckbox.checked = Boolean(getPersisted('fullAutoMounted', patternMounted(lastPattern)));
  mountedCheckbox.addEventListener('change', () => { setPersisted({ fullAutoMounted: mountedCheckbox.checked }); applyVisibility(); onInput(); });
  const mountedRow = el('label', { class: 'checkbox-field' }, [mountedCheckbox, i18nSpan('fields.fullAutoMounted')]);
  const customHint = el('p', { class: 'hint' });

  // The custom values start from (and follow) the last pattern chosen.
  function prefillCustomFrom(patternKey) {
    benchField.setValue(patternBenchR50Rad(patternKey));
    burstFactorField.setValue(patternBurstFactor(patternKey), patternKey);
    climbField.setValue(patternClimbRad(patternKey), patternKey);
    climbDirectionSelect.value = patternClimbDirection(patternKey);
    mountedCheckbox.checked = patternMounted(patternKey);
    setPersisted({ fullAutoClimbDirection: climbDirectionSelect.value, fullAutoMounted: mountedCheckbox.checked });
  }
  if (getPersisted('fullAutoBench', undefined) === undefined) prefillCustomFrom(lastPattern);

  const customBlock = el('div', {}, [
    customHint,
    mountedRow,
    benchField.node, benchHint, benchWarning,
    burstFactorField.node, burstFactorHint,
    climbField.node,
    labelled('fields.fullAutoClimbDirection', climbDirectionSelect),
    climbHint
  ]);

  // ---- Shooter class and burst length ----
  const shooterSelect = select('fullAutoShooterClass', SHOOTER_CLASSES, (key) => `hitProbability.fullAutoShooter.${key}`,
    getPersisted('fullAutoShooterClass', DEFAULT_SHOOTER_CLASS), (value) => { setPersisted({ fullAutoShooterClass: value }); onInput(); });
  const lengthSelect = select('fullAutoBurstLength', BURST_LENGTH_KEYS, (key) => `hitProbability.fullAutoBurstLength.${key}`,
    getPersisted('fullAutoBurstLength', DEFAULT_BURST_LENGTH_KEY), (value) => { setPersisted({ fullAutoBurstLength: value }); onInput(); });
  const lengthHint = el('p', { class: 'hint' });
  const positionHint = el('p', { class: 'hint' });

  const node = el('div', {}, [
    labelled('fields.fullAutoPattern', patternSelect),
    patternHint,
    customBlock,
    labelled('fields.fullAutoShooterClass', shooterSelect),
    labelled('fields.fullAutoBurstLength', lengthSelect),
    lengthHint,
    positionHint
  ]);

  // Whether the pattern in effect is a machine gun on a fixed mount: the Mounted MG pattern, or a custom one so marked.
  const isMounted = () => (patternSelect.value === FULL_AUTO_CUSTOM_PATTERN_KEY ? mountedCheckbox.checked : patternMounted(patternSelect.value));

  function applyVisibility() {
    const custom = patternSelect.value === FULL_AUTO_CUSTOM_PATTERN_KEY;
    customBlock.style.display = custom ? '' : 'none';
    // a mounted machine gun has no shooter class
    shooterSelect.disabled = isMounted();
    applyI18nText(patternHint, `hitProbability.fullAutoPatternHint.${patternSelect.value}`);
  }
  applyVisibility();

  // The custom values, in engine units; `null` while one of them is not a valid number.
  function getCustomValues() {
    const custom = {
      benchR50Rad: benchField.getEngineValue(),
      burstFactor: burstFactorField.getEngineValue(),
      climbRad: climbField.getEngineValue()
    };
    return Object.values(custom).every(Number.isFinite) ? { ...custom, climbDirection: climbDirectionSelect.value, mounted: mountedCheckbox.checked } : null;
  }

  // What the caller resolves the burst from.
  function getValues() {
    return {
      patternKey: patternSelect.value,
      lastPatternKey: lastPattern,
      shooterClass: shooterSelect.value,
      burstLengthKey: lengthSelect.value,
      custom: getCustomValues()
    };
  }

  // The hints that depend on the resolved burst: how many rounds the chosen length is, what the Position choice
  // means in the tables, and whether a custom bench precision is implausibly fine.
  function showResolved({ rounds, position, positionKey, mounted }) {
    applyI18nText(lengthHint, 'hitProbability.fullAutoBurstLengthHint', { rounds });
    if (mounted) {
      applyI18nText(positionHint, 'hitProbability.fullAutoPositionMounted');
    } else if (position.first === 1 && position.later === 1) {
      applyI18nText(positionHint, position.tabulated ? 'hitProbability.fullAutoPositionBase' : 'hitProbability.fullAutoPositionNoTable');
    } else {
      applyI18nText(positionHint, 'hitProbability.fullAutoPositionFactors', { first: position.first.toFixed(1), later: position.later.toFixed(1), climb: position.climb.toFixed(1) });
    }
    positionHint.setAttribute('data-position', positionKey);
    const custom = getCustomValues();
    benchWarning.style.display = patternSelect.value === FULL_AUTO_CUSTOM_PATTERN_KEY && custom && isImplausiblyPreciseBench(custom.benchR50Rad) ? '' : 'none';
    applyI18nText(customHint, 'hitProbability.fullAutoCustomHint', { pattern: t(`${LABEL_PREFIX}${lastPattern}`) });
  }

  return {
    node, getValues, showResolved,
    // for callers that need the fields themselves
    patternSelect, shooterSelect, lengthSelect, climbDirectionSelect, mountedCheckbox, benchField, burstFactorField, climbField, customBlock
  };
}
