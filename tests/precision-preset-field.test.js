import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './helpers/fake-dom.js';

installFakeDom();

const { initI18n } = await import('../src/i18n.js');
await initI18n();
const {
  resolveStoredPresetKey, presetUnitField, CUSTOM_PRESET_KEY, RIG_PRESET_KEY,
  BENCH_PRECISION_PRESETS, DEFAULT_BENCH_PRECISION_PRESET_KEY, SHOOTER_SKILL_PRESETS, SIGHTS_PRESETS, DEFAULT_SIGHTS_PRESET_KEY
} = await import('../src/ui/precision-preset-field.js');
const { mradToRad } = await import('../src/quantity.js');

test('the ladders: rifle default CH ord 0.115, sights default high-power optics 0, Marksman 0.16 mrad', () => {
  const value = (list, key) => list.find((p) => p.key === key).value;
  assert.equal(DEFAULT_BENCH_PRECISION_PRESET_KEY, 'chOrd');
  assert.equal(value(BENCH_PRECISION_PRESETS, 'chOrd'), mradToRad(0.115));
  assert.equal(BENCH_PRECISION_PRESETS.some((p) => p.key === 'basic'), false);
  assert.equal(value(BENCH_PRECISION_PRESETS, 'rpk74'), mradToRad(0.29));
  assert.equal(value(BENCH_PRECISION_PRESETS, 'pkmBurst'), mradToRad(1.15));
  assert.equal(value(BENCH_PRECISION_PRESETS, 'pktBurst'), mradToRad(0.69));
  const values = BENCH_PRECISION_PRESETS.map((p) => p.value);
  assert.deepEqual(values, [...values].sort((a, b) => a - b), 'the bench presets are in order of value');
  assert.equal(DEFAULT_SIGHTS_PRESET_KEY, 'opticsHigh');
  assert.equal(value(SIGHTS_PRESETS, 'opticsHigh'), 0);
  assert.equal(value(SIGHTS_PRESETS, 'ironOpen'), mradToRad(0.103));
  assert.equal(value(SHOOTER_SKILL_PRESETS, 'marksman'), mradToRad(0.16));
});

test('a stored pick: the stored number wins over the stored key', () => {
  const resolve = (key, mrad) => resolveStoredPresetKey(BENCH_PRECISION_PRESETS, key, mradToRad(mrad));
  assert.equal(resolve('sniper', 0.09), 'sniper', 'a key still holding its number is kept');
  assert.equal(resolve('basic', 0.14), 'dmr', 'a removed key is matched by its number');
  assert.equal(resolve('dmr', 0.20), 'svd', 'a re-valued key is matched by its number');
  assert.equal(resolve('dmr', 0.17), CUSTOM_PRESET_KEY, 'a number no preset holds is Custom');
  assert.equal(resolveStoredPresetKey(SHOOTER_SKILL_PRESETS, 'marksman', mradToRad(0.12)), CUSTOM_PRESET_KEY);
  assert.equal(resolve(RIG_PRESET_KEY, 0.123), RIG_PRESET_KEY);
  assert.equal(resolve(CUSTOM_PRESET_KEY, 0.09), CUSTOM_PRESET_KEY, 'Custom stays Custom even on a preset number');
});

test('presetUnitField writes a re-resolved key back and keeps the stored number', () => {
  const stored = { benchPrecision: mradToRad(0.14), benchPrecisionPreset: 'basic' };
  const field = presetUnitField({
    id: 'benchPrecision', presetList: BENCH_PRECISION_PRESETS, defaultKey: DEFAULT_BENCH_PRECISION_PRESET_KEY,
    labelPrefix: 'hitProbability.presetLabels.', max: mradToRad(3), step: mradToRad(0.01), onInput: () => {},
    getPersisted: (key, fallback) => (key in stored ? stored[key] : fallback),
    setPersisted: (patch) => Object.assign(stored, patch)
  });
  assert.equal(stored.benchPrecisionPreset, 'dmr');
  assert.equal(field.getEngineValue(), mradToRad(0.14));
});
