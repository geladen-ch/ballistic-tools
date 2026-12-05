import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './helpers/fake-dom.js';
import { freshId } from './helpers/fresh-import.js';

installFakeDom();

const {
  THEME_CHOICES, getTheme, setTheme, onThemeChange, resetThemeForTests,
  INDICATOR_STYLE_CHOICES, getIndicatorStyle, setIndicatorStyle,
  OUTPUT_UNIT_CHOICES, getOutputUnit, setOutputUnit,
  TARGET_LABEL_VISIBILITY_CHOICES, getTargetLabelVisibility, setTargetLabelVisibility
} = await import('../src/range-solver-prefs.js');
const { getCookie, setCookie, removeCookie } = await import('../src/cookies.js');

const THEME_COOKIE_NAME = 'ballistics_theme_v1';
const LEGACY_HIGH_CONTRAST_COOKIE_NAME = 'ballistics_range_solver_high_contrast_v1';
const INDICATOR_COOKIE_NAME = 'ballistics_range_solver_indicator_style_v1';
const OUTPUT_UNIT_COOKIE_NAME = 'ballistics_range_solver_output_unit_v1';
const LABEL_VISIBILITY_COOKIE_NAME = 'ballistics_range_solver_label_visibility_v1';

test.beforeEach(() => {
  resetThemeForTests();
  removeCookie(THEME_COOKIE_NAME);
  removeCookie(LEGACY_HIGH_CONTRAST_COOKIE_NAME);
  removeCookie(INDICATOR_COOKIE_NAME);
  removeCookie(OUTPUT_UNIT_COOKIE_NAME);
  removeCookie(LABEL_VISIBILITY_COOKIE_NAME);
});

test('THEME_CHOICES covers exactly what get/set accept, "dark" first (the default)', () => {
  assert.deepEqual(THEME_CHOICES.map((c) => c.value), ['dark', 'high-contrast-light', 'high-contrast-dark']);
});

test('defaults to "dark"', () => {
  assert.equal(getTheme(), 'dark');
});

test('setTheme updates the read value and persists to a cookie', () => {
  setTheme('high-contrast-dark');
  assert.equal(getTheme(), 'high-contrast-dark');
  assert.equal(getCookie(THEME_COOKIE_NAME), 'high-contrast-dark');
});

test('setTheme back to "dark" persists too, not just a non-default choice', () => {
  setTheme('high-contrast-light');
  setTheme('dark');
  assert.equal(getTheme(), 'dark');
  assert.equal(getCookie(THEME_COOKIE_NAME), 'dark');
});

test('setTheme ignores an unrecognized value', () => {
  setTheme('high-contrast-dark');
  setTheme('neon');
  assert.equal(getTheme(), 'high-contrast-dark');
});

test('a garbage/tampered cookie value falls back to "dark" rather than being trusted verbatim', async () => {
  setCookie(THEME_COOKIE_NAME, 'not-a-real-theme');
  const fresh = await import(`../src/range-solver-prefs.js?reload=${freshId()}`);
  assert.equal(fresh.getTheme(), 'dark');
});

test('setTheme notifies listeners with the new value', () => {
  const seen = [];
  const unsubscribe = onThemeChange((value) => seen.push(value));
  setTheme('high-contrast-light');
  setTheme('high-contrast-dark');
  assert.deepEqual(seen, ['high-contrast-light', 'high-contrast-dark']);
  unsubscribe();
  setTheme('dark');
  assert.deepEqual(seen, ['high-contrast-light', 'high-contrast-dark']); // no longer listening
});

test('setTheme to the same value twice in a row only notifies once (no-op on an unchanged value)', () => {
  const seen = [];
  onThemeChange((value) => seen.push(value));
  setTheme('high-contrast-light');
  setTheme('high-contrast-light');
  assert.deepEqual(seen, ['high-contrast-light']);
});

test('a value survives a fresh module load (session-to-session persistence)', async () => {
  setTheme('high-contrast-dark');
  const fresh = await import(`../src/range-solver-prefs.js?reload=${freshId()}`);
  assert.equal(fresh.getTheme(), 'high-contrast-dark');
});

test('someone who had the old boolean high-contrast toggle on migrates to "high-contrast-light" (the only high-contrast theme that existed before this one)', async () => {
  setCookie(LEGACY_HIGH_CONTRAST_COOKIE_NAME, 'true');
  const fresh = await import(`../src/range-solver-prefs.js?reload=${freshId()}`);
  assert.equal(fresh.getTheme(), 'high-contrast-light');
});

test('the legacy cookie is ignored once a real theme cookie already exists', async () => {
  setCookie(LEGACY_HIGH_CONTRAST_COOKIE_NAME, 'true');
  setCookie(THEME_COOKIE_NAME, 'high-contrast-dark');
  const fresh = await import(`../src/range-solver-prefs.js?reload=${freshId()}`);
  assert.equal(fresh.getTheme(), 'high-contrast-dark');
});

test('someone who never touched the old boolean toggle still defaults to "dark"', async () => {
  removeCookie(LEGACY_HIGH_CONTRAST_COOKIE_NAME);
  const fresh = await import(`../src/range-solver-prefs.js?reload=${freshId()}`);
  assert.equal(fresh.getTheme(), 'dark');
});

test('INDICATOR_STYLE_CHOICES covers exactly what get/set accept', () => {
  assert.deepEqual(INDICATOR_STYLE_CHOICES.map((c) => c.value), ['signs', 'arrows', 'udlr']);
});

test('indicator style defaults to "signs"', () => {
  assert.equal(getIndicatorStyle(), 'signs');
});

test('setIndicatorStyle updates the read value and persists to a cookie', () => {
  setIndicatorStyle('arrows');
  assert.equal(getIndicatorStyle(), 'arrows');
  assert.equal(getCookie(INDICATOR_COOKIE_NAME), 'arrows');
});

test('setIndicatorStyle accepts "udlr"', () => {
  setIndicatorStyle('udlr');
  assert.equal(getIndicatorStyle(), 'udlr');
  assert.equal(getCookie(INDICATOR_COOKIE_NAME), 'udlr');
});

test('a garbage/tampered cookie value falls back to "signs" rather than being trusted verbatim', () => {
  setCookie(INDICATOR_COOKIE_NAME, 'not-a-real-style');
  assert.equal(getIndicatorStyle(), 'signs');
});

test('setIndicatorStyle ignores an unrecognized value', () => {
  setIndicatorStyle('arrows');
  setIndicatorStyle('bogus');
  assert.equal(getIndicatorStyle(), 'arrows');
});

test('OUTPUT_UNIT_CHOICES covers exactly what get/set accept, "clicks" first (the default)', () => {
  assert.deepEqual(OUTPUT_UNIT_CHOICES.map((c) => c.value), ['clicks', 'mrad', 'moa']);
});

test('output unit defaults to "clicks"', () => {
  assert.equal(getOutputUnit(), 'clicks');
});

test('setOutputUnit updates the read value and persists to a cookie', () => {
  setOutputUnit('mrad');
  assert.equal(getOutputUnit(), 'mrad');
  assert.equal(getCookie(OUTPUT_UNIT_COOKIE_NAME), 'mrad');
});

test('setOutputUnit accepts "moa"', () => {
  setOutputUnit('moa');
  assert.equal(getOutputUnit(), 'moa');
  assert.equal(getCookie(OUTPUT_UNIT_COOKIE_NAME), 'moa');
});

test('a garbage/tampered cookie value falls back to "clicks" rather than being trusted verbatim', () => {
  setCookie(OUTPUT_UNIT_COOKIE_NAME, 'not-a-real-unit');
  assert.equal(getOutputUnit(), 'clicks');
});

test('setOutputUnit ignores an unrecognized value', () => {
  setOutputUnit('mrad');
  setOutputUnit('bogus');
  assert.equal(getOutputUnit(), 'mrad');
});

test('TARGET_LABEL_VISIBILITY_CHOICES covers exactly what get/set accept, "always" first (the default)', () => {
  assert.deepEqual(TARGET_LABEL_VISIBILITY_CHOICES.map((c) => c.value), ['always', 'declutter', 'tap']);
});

test('target label visibility defaults to "always"', () => {
  assert.equal(getTargetLabelVisibility(), 'always');
});

test('setTargetLabelVisibility updates the read value and persists to a cookie', () => {
  setTargetLabelVisibility('declutter');
  assert.equal(getTargetLabelVisibility(), 'declutter');
  assert.equal(getCookie(LABEL_VISIBILITY_COOKIE_NAME), 'declutter');
});

test('setTargetLabelVisibility accepts "tap"', () => {
  setTargetLabelVisibility('tap');
  assert.equal(getTargetLabelVisibility(), 'tap');
  assert.equal(getCookie(LABEL_VISIBILITY_COOKIE_NAME), 'tap');
});

test('a garbage/tampered cookie value falls back to "always" rather than being trusted verbatim', () => {
  setCookie(LABEL_VISIBILITY_COOKIE_NAME, 'not-a-real-mode');
  assert.equal(getTargetLabelVisibility(), 'always');
});

test('setTargetLabelVisibility ignores an unrecognized value', () => {
  setTargetLabelVisibility('declutter');
  setTargetLabelVisibility('bogus');
  assert.equal(getTargetLabelVisibility(), 'declutter');
});

test('zoom to ellipses is off until switched on, and remembered', async () => {
  const { isScopeEllipsesOn, setScopeEllipsesOn } = await import('../src/range-solver-prefs.js');
  removeCookie('ballistics_range_solver_scope_ellipses_v1');
  assert.equal(isScopeEllipsesOn(), false);
  setScopeEllipsesOn(true);
  assert.equal(isScopeEllipsesOn(), true);
  setScopeEllipsesOn(false);
  assert.equal(isScopeEllipsesOn(), false);
});
