import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, fireEvent } from './helpers/fake-dom.js';

installFakeDom();

const { makeElement } = await import('./helpers/fake-dom.js');
const { initI18n, t } = await import('../src/i18n.js');
await initI18n();
const { resetShotStateForTests } = await import('../src/shot-state.js');
const { setUnit, resetUnits } = await import('../src/prefs.js');
const { resetHitProbabilityStateForTests } = await import('../src/hit-probability-state.js');
const { removeCookie } = await import('../src/cookies.js');
const hitProbabilityView = await import('../src/views/hit-probability-view.js');

const HIT_PROBABILITY_COOKIE_NAME = 'ballistics_hit_probability_state_v2';

// This view's async initialization (fetching the target's result SVG and
// parsing it via DOMParser) needs real browser APIs the fake-dom test
// harness doesn't provide (its fetch stub only implements .json(), and
// there's no DOMParser polyfill) — so unlike the other views, this one
// isn't in views-smoke.test.js's generic mount-without-throwing loop.
// These tests instead cover the synchronous UI structure and interactions
// that don't depend on that async chain resolving; the illustration
// itself is verified by hand in a real browser.
test.beforeEach(() => {
  resetShotStateForTests();
  resetHitProbabilityStateForTests();
  removeCookie(HIT_PROBABILITY_COOKIE_NAME);
  resetUnits();
});

function findByTag(node, tag, out = []) {
  if (node.tagName === tag) out.push(node);
  for (const child of node.childNodes || []) findByTag(child, tag, out);
  return out;
}

function findById(node, id) {
  if (node.id === id) return node;
  for (const child of node.childNodes || []) {
    const found = findById(child, id);
    if (found) return found;
  }
  return null;
}

// Whether `node` is currently hidden by any ancestor's display:none —
// robust to exactly how many wrapper levels sit between a field's own
// input and whichever block actually gets toggled (a preset field has one
// more wrapper level than a plain one; fake-dom has no Element.closest()
// to shortcut this).
function isHidden(node) {
  let n = node;
  while (n) {
    if (n.style && n.style.display === 'none') return true;
    n = n.parentNode;
  }
  return false;
}

function settle(ms = 30) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Polls instead of sleeping a fixed duration — the target picker's grid
// fills in once its Promise.all() of per-target fetches resolves, and how
// long that takes depends on how loaded the machine is. A fixed settle()
// either wastes time or (under a busy full-suite run) returns too early;
// this waits only as long as it actually takes, up to a generous ceiling
// that only trips on a genuine hang.
async function waitFor(predicate, { timeout = 2000, interval = 5 } = {}) {
  const start = Date.now();
  while (!predicate()) {
    if (Date.now() - start > timeout) throw new Error('waitFor: timed out waiting for condition');
    await settle(interval);
  }
}

test('mount() builds a DOM tree without throwing, and cleans up on unmount', () => {
  const container = makeElement('main');
  let unmount;
  assert.doesNotThrow(() => { unmount = hitProbabilityView.mount(container); });
  assert.ok(container.childNodes.length > 0);
  assert.equal(typeof unmount, 'function');
  assert.doesNotThrow(() => unmount());
});

test('re-mounting into the same container replaces its content', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  const firstCount = container.childNodes.length;
  hitProbabilityView.mount(container);
  assert.equal(container.childNodes.length, firstCount);
});

test('exactly one of the two tabs is active, and clicking another switches which panel is visible', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);

  const tabButtons = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));
  assert.equal(tabButtons.length, 2);
  assert.equal(tabButtons.filter((b) => b.className.includes('active')).length, 1);
  assert.equal(tabButtons[0].className.includes('active'), true, 'Parameters should be the initial tab');

  const panels = findByTag(container, 'DIV').filter((d) => d.className && d.className.includes('input-panel'));
  assert.equal(panels.length, 2);
  assert.equal(isHidden(panels[0]), false, 'first panel visible by default');
  assert.equal(isHidden(panels[1]), true);

  fireEvent(tabButtons[1], 'click');
  assert.equal(tabButtons[1].className.includes('active'), true);
  assert.equal(tabButtons[0].className.includes('active'), false);
  assert.equal(isHidden(panels[1]), false);
  assert.equal(isHidden(panels[0]), true);
});

test('the simplified/detailed precision toggle never shows both interfaces at once', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  // Parameters is the default tab — both fields live here.

  const toggle = findById(container, 'simplifiedPrecisionEnabled');
  const benchField = findById(container, 'benchPrecision');
  const combinedField = findById(container, 'combinedPrecision');
  assert.ok(toggle && benchField && combinedField);

  // Detailed mode is the default.
  assert.equal(isHidden(benchField), false);
  assert.equal(isHidden(combinedField), true);

  toggle.checked = true;
  fireEvent(toggle, 'change');
  assert.equal(isHidden(combinedField), false, 'simplified block should now be visible');
  assert.equal(isHidden(benchField), true, 'detailed block should now be hidden');

  toggle.checked = false;
  fireEvent(toggle, 'change');
  assert.equal(isHidden(benchField), false, 'detailed block should be visible again');
  assert.equal(isHidden(combinedField), true, 'simplified block should be hidden again');
});

test('the moving-target checkbox (Parameters) reveals its own speed-error field', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  // Parameters is the default tab.

  const toggle = findById(container, 'movingTargetEnabled');
  const speedErrorField = findById(container, 'movingTargetSpeedError');
  assert.ok(toggle && speedErrorField);

  assert.equal(isHidden(speedErrorField), true);
  toggle.checked = true;
  fireEvent(toggle, 'change');
  assert.equal(isHidden(speedErrorField), false);
  toggle.checked = false;
  fireEvent(toggle, 'change');
  assert.equal(isHidden(speedErrorField), true);
});

test('the moving-target checkbox (Parameters) also reveals the speed field over in Simulation', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  const tabButtons = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));

  // Parameters is the default tab, where the checkbox lives.
  const toggle = findById(container, 'movingTargetEnabled');
  toggle.checked = true;
  fireEvent(toggle, 'change');

  fireEvent(tabButtons[1], 'click'); // Simulation, to check the other field's own visibility
  const speedField = findById(container, 'movingTargetSpeed');
  assert.ok(speedField);
  assert.equal(isHidden(speedField), false, 'checking the box in Parameters should reveal the field in Simulation too');
});

test('battle zero toggle reveals its range field', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  const tabButtons = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));
  fireEvent(tabButtons[1], 'click'); // Simulation

  const toggle = findById(container, 'battleZeroEnabled');
  const field = findById(container, 'battleZeroRange');
  assert.ok(toggle && field);
  assert.equal(isHidden(field), true);

  toggle.checked = true;
  fireEvent(toggle, 'change');
  assert.equal(isHidden(field), false);
});

test('the page title is translated via the real i18n key, not hardcoded', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  const h1 = findByTag(container, 'H1')[0];
  assert.equal(h1.textContent, t('hitProbability.title'));
});

test('hand-typing a preset field switches its select to "Custom"; picking a preset does not', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  // Parameters is the default tab — muzzleVelocitySD lives here.

  const numberInput = findById(container, 'muzzleVelocitySD');
  const select = numberInput.parentNode.childNodes[0];
  assert.equal(select.tagName, 'SELECT');
  assert.equal(select.value, 'factoryMatch', 'default preset should be selected initially');

  numberInput.value = '6.5';
  fireEvent(numberInput, 'input');
  assert.equal(select.value, '__custom__', 'typing a value by hand should switch the select to Custom');

  select.value = 'surplus';
  fireEvent(select, 'change');
  assert.equal(numberInput.value, '9', 'picking a preset should still pre-fill the field');
  assert.equal(select.value, 'surplus', 'picking a preset should not itself flip back to Custom');
});

test('Parameters and Simulation field values survive navigating away and back (unmount/remount)', () => {
  const container = makeElement('main');
  const unmount = hitProbabilityView.mount(container);
  let tabButtons = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));

  // Parameters is the default tab.
  const windField = findById(container, 'windMedianError');
  windField.value = '3';
  fireEvent(windField, 'input');

  fireEvent(tabButtons[1], 'click'); // Simulation
  const rangeField = findById(container, 'targetRange');
  rangeField.value = '600';
  fireEvent(rangeField, 'input');

  const battleZeroToggle = findById(container, 'battleZeroEnabled');
  battleZeroToggle.checked = true;
  fireEvent(battleZeroToggle, 'change');

  unmount();
  hitProbabilityView.mount(container); // simulate navigating to another tool and back

  tabButtons = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));
  assert.equal(findById(container, 'windMedianError').value, '3', 'Parameters field value should survive remount');

  fireEvent(tabButtons[1], 'click');
  assert.equal(findById(container, 'targetRange').value, '600', 'Simulation field value should survive remount');
  assert.equal(findById(container, 'battleZeroEnabled').checked, true, 'toggle state should survive remount');
  assert.equal(isHidden(findById(container, 'battleZeroRange')), false, 'the field a restored toggle reveals should already be visible on remount');
});

test('the target picker offers a thumbnail button per catalog target, and remembers the selection', async () => {
  // Unlike the result-SVG fetch (.text() + DOMParser, unsupported under
  // fake-dom), populating the picker only needs loadTarget()'s own
  // fetch()+.json() call, which fake-dom's fetch stub does support — so
  // this part of the async chain genuinely resolves here.
  const container = makeElement('main');
  const unmount = hitProbabilityView.mount(container);
  // Waits for the picker grid's own async population rather than a fixed
  // delay — how long the parallel per-target loadTarget() calls take
  // depends on machine load, and a fixed sleep was intermittently too
  // short under a busy full-suite run.
  await waitFor(() => findByTag(container, 'BUTTON').some((b) => b.className && b.className.includes('target-picker-item')));

  const tabButtons = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));
  fireEvent(tabButtons[1], 'click'); // Simulation

  const pickerButtons = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('target-picker-item'));
  assert.equal(pickerButtons.length, 21, 'one button per catalog target');
  const thumbSrcs = pickerButtons.map((b) => findByTag(b, 'IMG')[0].src);
  assert.ok(thumbSrcs[0].endsWith('/targets/circle-gong-thumb.svg'));
  assert.ok(thumbSrcs[1].endsWith('/targets/rect-plate-thumb.svg'));
  assert.ok(thumbSrcs[2].endsWith('/targets/issf-300m-thumb.svg'));
  assert.ok(thumbSrcs[3].endsWith('/targets/ch-300m-b4-thumb.svg'));
  assert.ok(thumbSrcs[4].endsWith('/targets/ch-300m-b10-thumb.svg'));
  assert.ok(thumbSrcs[5].endsWith('/targets/ussr-4-thumb.svg'));
  assert.ok(thumbSrcs[6].endsWith('/targets/ussr-5-thumb.svg'));
  assert.ok(thumbSrcs[7].endsWith('/targets/ussr-8-thumb.svg'));
  assert.ok(thumbSrcs[8].endsWith('/targets/ch-campagne-e-thumb.svg'));
  assert.ok(thumbSrcs[9].endsWith('/targets/ch-campagne-f-thumb.svg'));
  assert.ok(thumbSrcs[10].endsWith('/targets/ch-campagne-g-thumb.svg'));
  assert.ok(thumbSrcs[11].endsWith('/targets/ch-campagne-h-thumb.svg'));
  assert.ok(thumbSrcs[12].endsWith('/targets/ch-campagne-k-thumb.svg'));
  assert.ok(thumbSrcs[13].endsWith('/targets/ch-nttc-score-thumb.svg'));
  assert.ok(thumbSrcs[14].endsWith('/targets/square-2m-thumb.svg'));
  assert.ok(thumbSrcs[15].endsWith('/targets/killer-tubby-thumb.svg'));
  assert.ok(thumbSrcs[16].endsWith('/targets/el-intendente-thumb.svg'));
  assert.ok(thumbSrcs[17].endsWith('/targets/ipsc-popper-thumb.svg'));
  assert.ok(thumbSrcs[18].endsWith('/targets/ipsc-popper-mini-thumb.svg'));
  assert.ok(thumbSrcs[19].endsWith('/targets/ipsc-target-thumb.svg'));
  assert.ok(thumbSrcs[20].endsWith('/targets/ipsc-target-mini-thumb.svg'));
  assert.equal(pickerButtons[0].className, 'target-picker-item active', 'default selection should be the first catalog entry');
  assert.equal(pickerButtons[1].className, 'target-picker-item');

  fireEvent(pickerButtons[1], 'click');
  await settle();
  assert.equal(pickerButtons[1].className, 'target-picker-item active');
  assert.equal(pickerButtons[0].className, 'target-picker-item');

  unmount();
  const unmount2 = hitProbabilityView.mount(container);
  await waitFor(() => findByTag(container, 'BUTTON').some((b) => b.className && b.className.includes('target-picker-item')));
  const tabButtons2 = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));
  fireEvent(tabButtons2[1], 'click');
  const pickerButtons2 = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('target-picker-item'));
  assert.equal(pickerButtons2[1].className, 'target-picker-item active', 'target selection should survive remount');
  unmount2();
});

test('the illustration zoom slider is present with a sensible default, and dragging it before the target has loaded does not throw', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  const tabButtons = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));
  fireEvent(tabButtons[1], 'click'); // Simulation

  const slider = findById(container, 'illustrationZoom');
  assert.ok(slider, 'illustrationZoom slider should exist');
  assert.equal(slider.value, '1');

  // The result SVG fetch never resolves under fake-dom (see the file
  // header), so illustrationSvgRoot stays null — applyZoom() has to no-op
  // safely rather than throw when the slider fires before that.
  slider.value = '2';
  assert.doesNotThrow(() => fireEvent(slider, 'input'));
});

test('the "Impacts to scale" checkbox is present, on by default, and safe to toggle before the target has loaded', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  const tabButtons = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));
  fireEvent(tabButtons[1], 'click'); // Simulation

  const checkbox = findById(container, 'impactsToScale');
  assert.ok(checkbox, 'impactsToScale checkbox should exist');
  assert.equal(checkbox.checked, true, '"Impacts to scale" should default to on');

  checkbox.checked = false;
  assert.doesNotThrow(() => fireEvent(checkbox, 'change'));
});

test('the illustration zoom and "Impacts to scale" survive navigating away and back (unmount/remount)', () => {
  const container = makeElement('main');
  const unmount = hitProbabilityView.mount(container);
  let tabButtons = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));
  fireEvent(tabButtons[1], 'click'); // Simulation

  const slider = findById(container, 'illustrationZoom');
  slider.value = '2';
  fireEvent(slider, 'input');

  const checkbox = findById(container, 'impactsToScale');
  checkbox.checked = false;
  fireEvent(checkbox, 'change');

  unmount();
  hitProbabilityView.mount(container); // simulate navigating to another tool and back

  tabButtons = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));
  fireEvent(tabButtons[1], 'click');
  assert.equal(findById(container, 'illustrationZoom').value, '2', 'zoom should survive remount');
  assert.equal(findById(container, 'impactsToScale').checked, false, '"Impacts to scale" should survive remount');
});

test('Single shot is the default scenario, with the spotter-corrected-only inputs and secondary result cards all hidden', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  const tabButtons = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));

  fireEvent(tabButtons[1], 'click'); // Simulation
  const scenarioSelect = findById(container, 'scenario');
  assert.ok(scenarioSelect, 'scenario select should exist');
  assert.equal(scenarioSelect.value, 'singleShot');
  assert.equal(isHidden(findById(container, 'sightingShotCount')), true);
  assert.equal(isHidden(findById(container, 'spotterMeasure')), true, "spotter's measure lives alongside the scenario picker in Simulation");

  // The H2 headings that only appear for other scenarios: the second
  // per-zone card, the hit-count card (full auto) and the second
  // contribution card should be hidden.
  const h2s = findByTag(container, 'H2');
  assert.equal(h2s.length, 6, 'primary perZone + secondary perZone + hit counts + illustration + primary/secondary contribution');
  assert.equal(h2s[0].textContent, t('hitProbability.perZoneHeading'));
  assert.equal(isHidden(h2s[1]), true, 'secondary per-zone card should be hidden for Single shot');
  assert.equal(isHidden(h2s[2]), true, 'hit-count card should be hidden for Single shot');
  assert.equal(isHidden(h2s[5]), true, 'secondary contribution card should be hidden for Single shot');
});

test('switching to Spotter-corrected reveals the scenario-specific inputs and relabels/reveals both result sections', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  const tabButtons = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));

  fireEvent(tabButtons[1], 'click'); // Simulation
  const scenarioSelect = findById(container, 'scenario');
  scenarioSelect.value = 'spotterCorrected';
  fireEvent(scenarioSelect, 'change');

  assert.equal(isHidden(findById(container, 'sightingShotCount')), false, 'sighting shot count should now be visible');
  assert.equal(isHidden(findById(container, 'spotterMeasure')), false, "spotter's measure should now be visible");

  const h2s = findByTag(container, 'H2');
  assert.equal(h2s[0].textContent, t('hitProbability.perZoneHeadingSighting'));
  assert.equal(h2s[1].textContent, t('hitProbability.perZoneHeadingCorrected'));
  assert.equal(isHidden(h2s[1]), false, 'secondary per-zone card should now be visible');
  assert.equal(isHidden(h2s[2]), true, 'hit-count card stays hidden for Spotter-corrected');
  assert.equal(h2s[4].textContent, t('hitProbability.contributionHeadingSighting'));
  assert.equal(h2s[5].textContent, t('hitProbability.contributionHeadingCorrected'));
  assert.equal(isHidden(h2s[5]), false, 'secondary contribution card should now be visible');
});

// Regression test for a real bug: spotterMeasure was built with the same
// unit-aware presetUnitField()/unitField() machinery as benchPrecision/
// shooterSkill/combinedPrecision right next to it, but had no
// FIELD_UNITS entry (src/units.js), so it silently never converted to
// the user's angleDispersion (MOA) preference the way its siblings do.
test('with the angleDispersion preference set to MOA, spotter\'s measure follows it like its sibling precision fields', () => {
  setUnit('angleDispersion', 'arcmin');
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  const tabButtons = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));

  fireEvent(tabButtons[1], 'click'); // Simulation
  const scenarioSelect = findById(container, 'scenario');
  scenarioSelect.value = 'spotterCorrected';
  fireEvent(scenarioSelect, 'change');

  const spotterInput = findById(container, 'spotterMeasure');
  // Default preset ('master') is 0.05 mrad = 0.1719... MOA, rounded to
  // angleDispersion's own 2 display decimals.
  assert.equal(spotterInput.value, '0.17');
});

test('the scenario selection survives navigating away and back (unmount/remount)', () => {
  const container = makeElement('main');
  const unmount = hitProbabilityView.mount(container);
  const tabButtons = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));
  fireEvent(tabButtons[1], 'click');
  const scenarioSelect = findById(container, 'scenario');
  scenarioSelect.value = 'spotterCorrected';
  fireEvent(scenarioSelect, 'change');

  unmount();
  hitProbabilityView.mount(container);
  const tabButtons2 = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));
  fireEvent(tabButtons2[1], 'click');
  assert.equal(findById(container, 'scenario').value, 'spotterCorrected', 'scenario should survive remount');
  assert.equal(isHidden(findById(container, 'sightingShotCount')), false);
});

test('every preset of the estimation-error fields shows its own value, not one rounded away by the display precision', async () => {
  const container = makeElement('main');
  const unmount = hitProbabilityView.mount(container);
  const input = findById(container, 'distanceMedianError');
  const select = input && input.parentNode.childNodes.find((n) => n.tagName === 'SELECT');
  assert.ok(select && input);
  select.value = 'laser';
  fireEvent(select, 'change');
  assert.equal(input.value, '0.14');
  if (typeof unmount === 'function') unmount();
});

test('Save typical stores the condition errors with the moving target; Load typical puts them back, each select on its preset or Custom', async () => {
  const { getTypicalConditionErrors, builtInTypicalConditionErrors } = await import('../src/typical-condition-errors.js');
  removeCookie('ballistics_typical_condition_errors_v1');
  const container = makeElement('main');
  const unmount = hitProbabilityView.mount(container);
  const input = (id) => findById(container, id);
  const select = (id) => input(id).parentNode.childNodes.find((n) => n.tagName === 'SELECT');
  const pick = (id, key) => { select(id).value = key; fireEvent(select(id), 'change'); };
  const status = () => findByTag(container, 'SPAN').find((n) => n.className === 'hp-typical-status');

  // Nothing saved yet: Load typical gives the built-in set.
  pick('windMedianError', 'poor');
  fireEvent(input('loadTypicalConditionErrors'), 'click');
  assert.equal(select('windMedianError').value, 'good');
  assert.equal(select('distanceMedianError').value, 'laser');
  assert.equal(select('tempMedianError').value, 'pocketThermometer');
  assert.equal(select('pressureMedianError').value, 'pocketBarometer');
  assert.equal(input('movingTargetEnabled').checked, false);
  assert.equal(status().textContent, t('hitProbability.typicalLoaded'));

  pick('windMedianError', 'poor');
  input('distanceMedianError').value = '5';
  fireEvent(input('distanceMedianError'), 'input');
  input('movingTargetEnabled').checked = true;
  fireEvent(input('movingTargetEnabled'), 'change');
  pick('movingTargetSpeed', 'walking');
  fireEvent(input('saveTypicalConditionErrors'), 'click');
  assert.equal(status().textContent, t('hitProbability.typicalSaved'));
  const saved = getTypicalConditionErrors();
  assert.notDeepEqual(saved, builtInTypicalConditionErrors());
  assert.equal(saved.windMedianErrorMs, 2);
  assert.ok(Math.abs(saved.distanceMedianError - 0.05) < 1e-12);
  assert.deepEqual(saved.movingTarget, { enabled: true, speedMs: 1.5, speedMedianError: 0.1 });

  pick('windMedianError', 'ideal');
  pick('movingTargetSpeed', 'static');
  input('movingTargetEnabled').checked = false;
  fireEvent(input('movingTargetEnabled'), 'change');
  fireEvent(input('loadTypicalConditionErrors'), 'click');
  assert.equal(select('windMedianError').value, 'poor');
  assert.equal(select('distanceMedianError').value, '__custom__');
  assert.equal(input('distanceMedianError').value, '5');
  assert.equal(select('movingTargetSpeed').value, 'walking');
  assert.equal(input('movingTargetEnabled').checked, true);
  assert.equal(isHidden(input('movingTargetSpeedError')), false, 'the moving target\'s fields shown again');
  unmount();

  // Loaded values are the panel's own again: they survive a remount.
  hitProbabilityView.mount(container);
  assert.equal(select('windMedianError').value, 'poor');
  assert.equal(input('movingTargetEnabled').checked, true);
});

test('a preset picked over the cartridge\'s own ("This rig\'s") survives navigating away and back; another cartridge selects its own again', async () => {
  // (The cartridge is changed the way it happens in practice: elsewhere -- the Guns view -- then back here.)
  const { saveRifleState } = await import('../src/shot-state.js');
  const { saveUserRifle } = await import('../src/user-library.js');
  const { RIG_PRESET_KEY: RIG } = await import('../src/ui/preset-keys.js');
  const load = (id, extras) => ({ id, name: id, muzzleVelocity: 790, bulletId: 'geladen-308-178-eld-m', ...extras });
  saveUserRifle({
    id: 'hpRigRifle', name: 'Rig rifle', defaultSightHeightM: 0.05, defaultZeroRangeM: 100,
    defaultClickUnit: 'mrad', defaultClickHorizontal: 0.1, defaultClickVertical: 0.1,
    cartridges: [
      load('c1', { muzzleVelocitySD: 6, precision: { mode: 'own', r50Rad: 0.0001 } }),
      load('c2', { muzzleVelocitySD: 4, precision: { mode: 'own', r50Rad: 0.00012 } })
    ]
  });
  saveRifleState({ library: { rifleId: 'hpRigRifle', cartridgeId: 'c1' } });

  const container = makeElement('main');
  const input = (id) => findById(container, id);
  const select = (id) => input(id).parentNode.childNodes.find((n) => n.tagName === 'SELECT');
  const pick = (id, key) => { select(id).value = key; fireEvent(select(id), 'change'); };
  // The stored rifle+cartridge is restored once the built-in rifle catalog has loaded, and that restore reports the
  // cartridge again: wait for it.
  const mount = async () => {
    const unmount = hitProbabilityView.mount(container);
    const restored = () => select('benchPrecision').childNodes.some((o) => o.value === RIG);
    for (let i = 0; i < 200 && !restored(); i++) await new Promise((r) => setTimeout(r, 5));
    assert.ok(restored(), 'the stored rifle was restored');
    return unmount;
  };

  let unmount = await mount();
  assert.equal(select('benchPrecision').value, RIG, 'a fresh cartridge selects its own precision');
  assert.equal(select('muzzleVelocitySD').value, RIG);

  pick('benchPrecision', 'sniper');
  pick('muzzleVelocitySD', 'surplus');
  unmount();
  unmount = await mount();
  assert.equal(select('benchPrecision').value, 'sniper', 'the pick survives the remount');
  assert.equal(select('muzzleVelocitySD').value, 'surplus');

  pick('benchPrecision', RIG);
  unmount();
  unmount = await mount();
  assert.equal(select('benchPrecision').value, RIG, '"This rig\'s" picked again is kept too');

  pick('benchPrecision', 'sniper');
  pick('muzzleVelocitySD', 'surplus');
  unmount();
  saveRifleState({ library: { rifleId: 'hpRigRifle', cartridgeId: 'c2' } });
  unmount = await mount();
  assert.equal(select('benchPrecision').value, RIG, 'another cartridge selects its own precision');
  assert.equal(select('muzzleVelocitySD').value, RIG);
  unmount();
});

function openSimulation(container) {
  const tabButtons = findByTag(container, 'BUTTON').filter((b) => b.className && b.className.includes('tab-btn'));
  fireEvent(tabButtons[1], 'click');
}

function chooseScenario(container, key) {
  const select = findById(container, 'scenario');
  select.value = key;
  fireEvent(select, 'change');
}

test('Full auto: its inputs, hit-count card and Parameters hint appear only for that scenario, and the custom values only for a custom pattern', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  openSimulation(container);
  for (const id of ['fullAutoPattern', 'fullAutoShooterClass', 'fullAutoBurstLength']) assert.equal(isHidden(findById(container, id)), true, `${id} hidden for Single shot`);

  chooseScenario(container, 'fullAuto');
  for (const id of ['fullAutoPattern', 'fullAutoShooterClass', 'fullAutoBurstLength']) assert.equal(isHidden(findById(container, id)), false, `${id} visible for Full auto`);
  assert.equal(isHidden(findById(container, 'sightingShotCount')), true);
  const h2s = findByTag(container, 'H2');
  assert.equal(h2s[0].textContent, t('hitProbability.perZoneHeadingBurst'));
  assert.equal(isHidden(h2s[2]), false, 'hit-count card visible');
  assert.equal(h2s[2].textContent, t('hitProbability.hitCountHeading'));
  assert.equal(h2s[4].textContent, t('hitProbability.contributionHeadingLaterRounds'));

  const pattern = findById(container, 'fullAutoPattern');
  assert.equal(pattern.value, 'arLowRecoil');
  for (const id of ['fullAutoBench', 'fullAutoBurstFactor', 'fullAutoClimb', 'fullAutoClimbDirection']) assert.equal(isHidden(findById(container, id)), true, `${id} hidden for a named pattern`);
  pattern.value = 'custom';
  fireEvent(pattern, 'change');
  for (const id of ['fullAutoBench', 'fullAutoBurstFactor', 'fullAutoClimb', 'fullAutoClimbDirection']) assert.equal(isHidden(findById(container, id)), false, `${id} visible for a custom pattern`);

  chooseScenario(container, 'singleShot');
  assert.equal(isHidden(findById(container, 'fullAutoPattern')), true);
  assert.equal(isHidden(findByTag(container, 'H2')[2]), true, 'hit-count card hidden again');
});

test('Full auto: the Position choice it uses stays visible in the simplified precision form, without the skill-modifier hint', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  const toggle = findById(container, 'simplifiedPrecisionEnabled');
  toggle.checked = true;
  fireEvent(toggle, 'change');
  const position = findById(container, 'position');
  assert.equal(isHidden(position), true, 'single shot, simplified: the position is not used');

  chooseScenario(container, 'fullAuto'); // the scenario select is on the Simulation tab; the position stays on Parameters
  assert.equal(isHidden(position), false, 'full auto, simplified: the position is used, so shown');
  assert.equal(isHidden(findById(container, 'i18n-hitProbability-positionHint')), true, 'the single-shot hint does not apply');

  chooseScenario(container, 'singleShot');
  assert.equal(isHidden(position), true);
  toggle.checked = false;
  fireEvent(toggle, 'change');
  assert.equal(isHidden(position), false);
  assert.equal(isHidden(findById(container, 'i18n-hitProbability-positionHint')), false);
});

test('Full auto: the custom values start from the last pattern chosen', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  openSimulation(container);
  chooseScenario(container, 'fullAuto');
  const pattern = findById(container, 'fullAutoPattern');
  pattern.value = 'arHeavyRecoil';
  fireEvent(pattern, 'change');
  pattern.value = 'custom';
  fireEvent(pattern, 'change');
  assert.equal(Number(findById(container, 'fullAutoBurstFactor').value), 3.15);
  assert.ok(Math.abs(Number(findById(container, 'fullAutoClimb').value) - 1.55) < 0.01, 'climb in mrad, the default angular unit');
  const bench = findById(container, 'fullAutoBench');
  assert.ok(Math.abs(Number(bench.value) - 0.53) < 1e-9, 'the AKM pattern\'s bench precision, R50 in mrad');
  const benchPreset = findByTag(bench.parentNode, 'SELECT')[0];
  assert.equal(benchPreset.value, 'akmAk47', 'shown as the AKM bench preset');
  assert.equal(isHidden(findById(container, 'i18n-hitProbability-fullAutoBenchHint')), false, 'hinted as a bench precision');
  for (const key of ['fullAutoBurstFactorHint', 'fullAutoClimbHint']) assert.equal(isHidden(findById(container, `i18n-hitProbability-${key}`)), false, key);
  const burstFactorLabel = findByTag(findById(container, 'fullAutoBurstFactor').parentNode.parentNode, 'LABEL')[0];
  assert.ok(burstFactorLabel.textContent.endsWith('(×)'), 'the burst factor shows its "×" where the others show their unit');
  assert.equal(findById(container, 'fullAutoClimbDirection').value, 'up45', 'the AKM climbs up and to the right');
  pattern.value = 'arLowRecoil';
  fireEvent(pattern, 'change');
  pattern.value = 'custom';
  fireEvent(pattern, 'change');
  assert.equal(findById(container, 'fullAutoClimbDirection').value, 'random', 'the AK-74 climbs in a random direction');
});

test('Full auto: the mounted-MG mark shows for a custom pattern only, follows the last pattern, and disables the shooter class', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  openSimulation(container);
  chooseScenario(container, 'fullAuto');
  const pattern = findById(container, 'fullAutoPattern');
  const mounted = findById(container, 'fullAutoMounted');
  const shooter = findById(container, 'fullAutoShooterClass');
  const choose = (key) => { pattern.value = key; fireEvent(pattern, 'change'); };
  assert.equal(isHidden(mounted), true, 'hidden for a named pattern');
  assert.equal(shooter.disabled, false);
  choose('mountedMg');
  assert.equal(isHidden(mounted), true, 'hidden for the Mounted MG pattern too');
  assert.equal(shooter.disabled, true, 'a mounted MG has no shooter class');
  assert.ok(findByTag(container, 'P').some((p) => p.getAttribute('data-i18n') === 'hitProbability.fullAutoPositionMounted'), 'the position hint says the position does not apply');
  choose('custom');
  assert.equal(isHidden(mounted), false, 'shown for a custom pattern');
  assert.equal(mounted.checked, true, 'starts from the last pattern, the Mounted MG');
  const climbPreset = findByTag(findById(container, 'fullAutoClimb').parentNode, 'SELECT')[0];
  assert.equal(climbPreset.value, 'mountedMg', 'the climb shows the pattern\'s own preset, not another one of the same value');
  assert.equal(shooter.disabled, true);
  mounted.checked = false;
  fireEvent(mounted, 'change');
  assert.equal(shooter.disabled, false);
  choose('arHeavyRecoil');
  choose('custom');
  assert.equal(mounted.checked, false, 'starts from the last pattern, the AKM');
});

test('Full auto: a custom bench precision under half the AK-74\'s shows the warning, and the burst length shows its rounds', () => {
  const container = makeElement('main');
  hitProbabilityView.mount(container);
  openSimulation(container);
  chooseScenario(container, 'fullAuto');
  const pattern = findById(container, 'fullAutoPattern');
  pattern.value = 'custom';
  fireEvent(pattern, 'change');
  const warning = findById(container, 'i18n-hitProbability-fullAutoBenchWarning');
  assert.equal(isHidden(warning), true);
  const bench = findById(container, 'fullAutoBench');
  bench.value = '0.1';
  fireEvent(bench, 'input');
  assert.equal(isHidden(warning), false);

  const length = findById(container, 'fullAutoBurstLength');
  length.value = 'suppressive';
  fireEvent(length, 'change');
  assert.ok(findById(container, 'i18n-hitProbability-fullAutoBurstLengthHint').textContent.includes('30'));
});

test('Full auto: the choices survive navigating away and back (unmount/remount)', () => {
  const container = makeElement('main');
  const unmount = hitProbabilityView.mount(container);
  openSimulation(container);
  chooseScenario(container, 'fullAuto');
  const choices = { fullAutoPattern: 'lmgHeavyRecoil', fullAutoShooterClass: 'average', fullAutoBurstLength: 'long', fullAutoClimbDirection: 'random' };
  for (const [id, value] of Object.entries(choices)) {
    const select = findById(container, id);
    select.value = value;
    fireEvent(select, 'change');
  }
  unmount();
  hitProbabilityView.mount(container);
  openSimulation(container);
  for (const [id, value] of Object.entries(choices)) assert.equal(findById(container, id).value, value, id);
});
