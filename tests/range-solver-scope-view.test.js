import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, installFakeIndexedDb, fireEvent, makeElement } from './helpers/fake-dom.js';
import { warmCatalogs } from './helpers/warm-catalogs.js';

installFakeDom();
installFakeIndexedDb();

const { initI18n, t } = await import('../src/i18n.js');
const { removeCookie } = await import('../src/cookies.js');
await initI18n();
await warmCatalogs();

const { saveUserScope, saveUserRifle } = await import('../src/user-library.js');
const reticleLibrary = await import('../src/reticle-library.js');
const { saveRifleState, resetShotStateForTests } = await import('../src/shot-state.js');
const { resetRangeSolverNavForTests } = await import('../src/range-solver-nav.js');
const { resetRangeSolverStateForTests } = await import('../src/range-solver-state.js');
const prefs = await import('../src/range-solver-prefs.js');
const { defaultScopeRecord, DEFAULT_CLICK_RAD } = await import('../src/scope-record.js');
const { createDocument } = await import('../src/reticle/model.js');
const { fieldOfViewAngle, mradToRad } = await import('../src/quantity.js');
const { resetUnits } = await import('../src/prefs.js');
const { resolveRifleOptic, rifleOpticKey } = await import('../src/rifle-optic.js');
const { zoomRingSlider } = await import('../src/ui/zoom-ring-slider.js');
const { scopeView, rangeSolverScopeSettings } = await import('../src/ui/range-solver/scope-view.js');
const { wheelZoomDelta, pinchWheelFactor, wheelStepZoom } = await import('../src/ui/zoom-gestures.js');
const { settleZoom } = await import('../src/reticle/sight-picture.js');
const rangeSolverView = await import('../src/views/range-solver-view.js');
const { setFireConfig, resetFireConfigForTests } = await import('../src/range-solver-fire-config.js');

test.beforeEach(async () => {
  localStorage.clear();
  resetUnits();
  resetShotStateForTests();
  resetRangeSolverNavForTests();
  resetRangeSolverStateForTests();
  prefs.setScopeViewOn(false);
  prefs.setScopeAimMode('hold');
  prefs.setScopeRingPosition('auto');
  prefs.setScopeBdcOverlayOn(false);
  prefs.setScopeHoldoverOn(true);
  prefs.setScopeWindHoldsOn(true);
  prefs.setBdcRangeDisplay('callout');
  prefs.setReticleOverlayColor('auto');
  prefs.setReticleOverlayShape('dots');
  prefs.setScopeEllipsesOn(false);
  await reticleLibrary.resetReticleLibraryForTests();
});

const settle = (ms = 60) => new Promise((resolve) => setTimeout(resolve, ms));
// Waits for `ready()`, polling: what is loaded or computed asynchronously
// (the rifle's optic, the BDC overlay's trajectories) takes as long as a
// loaded machine makes it, so no fixed delay is safe.
async function waitFor(ready, what, timeoutMs = 20000) {
  const until = Date.now() + timeoutMs;
  while (!ready()) {
    if (Date.now() > until) throw new Error(`timed out waiting for ${what}`);
    await settle(20);
  }
}

function findAll(node, pred, out = []) {
  if (pred(node)) out.push(node);
  for (const child of node.childNodes || []) findAll(child, pred, out);
  return out;
}
const hasClass = (cls) => (n) => typeof n.className === 'string' && n.className.split(' ').includes(cls);
const byClass = (root, cls) => findAll(root, (n) => hasClass(cls)(n) || (n.getAttribute && (n.getAttribute('class') || '').split(' ').includes(cls)));
function isHidden(node) {
  for (let n = node; n; n = n.parentNode) if (n.style && n.style.display === 'none') return true;
  return false;
}

function userReticle(id) {
  return reticleLibrary.saveUserReticle({ ...createDocument(), id, manufacturer: 'Acme', model: id });
}
function userScope(overrides = {}) {
  return saveUserScope({
    ...defaultScopeRecord(), id: 'user-scope-1', manufacturer: 'Acme', model: '5-25x56', reticleIds: ['user-reticle-1'],
    fovMaxRad: fieldOfViewAngle(7.5, 100), fovMinRad: fieldOfViewAngle(1.5, 100), magnificationMin: 5, magnificationMax: 25,
    clickUnit: 'mrad', clickHorizontalRad: DEFAULT_CLICK_RAD.mrad, clickVerticalRad: DEFAULT_CLICK_RAD.mrad,
    ...overrides
  });
}
function userRifle(overrides = {}) {
  return saveUserRifle({
    id: 'user-rifle-1', name: 'My Rifle', defaultSightHeightM: 0.05, defaultZeroRangeM: 100, defaultTwistDirection: 'right',
    defaultClickUnit: 'mrad', defaultClickHorizontalRad: mradToRad(0.1), defaultClickVerticalRad: mradToRad(0.1), source: '',
    cartridges: [{ id: 'c1', name: 'Load', muzzleVelocity: 850, referenceTempC: 15, velocityTempSensitivity: 0, bulletId: 'nato-m855' }],
    ...overrides
  });
}

test('a rifle\'s optic: its own reticle, else the scope\'s first that loads; anything missing is null', async () => {
  userReticle('user-reticle-1');
  userReticle('user-reticle-2');
  userScope({ reticleIds: ['user-reticle-1', 'user-reticle-2'] });
  let optic = await resolveRifleOptic({ id: 'r', scopeId: 'user-scope-1', reticleId: 'user-reticle-2' });
  assert.equal(optic.scope.id, 'user-scope-1');
  assert.equal(optic.reticle.id, 'user-reticle-2');
  optic = await resolveRifleOptic({ id: 'r', scopeId: 'user-scope-1', reticleId: 'gone' });
  assert.equal(optic.reticle.id, 'user-reticle-1');
  userScope({ reticleIds: ['gone', 'user-reticle-2'] });
  optic = await resolveRifleOptic({ id: 'r', scopeId: 'user-scope-1' });
  assert.equal(optic.reticle.id, 'user-reticle-2');

  const builtIn = await resolveRifleOptic({ id: 'r', scopeId: 'sb-pm2-3-20x50', reticleId: 'sb-p4fl' });
  assert.equal(builtIn.scope.id, 'sb-pm2-3-20x50');
  assert.equal(builtIn.reticle.id, 'sb-p4fl');

  assert.equal(await resolveRifleOptic(null), null);
  assert.equal(await resolveRifleOptic({ id: 'r' }), null);
  assert.equal(await resolveRifleOptic({ id: 'r', scopeId: 'user-scope-missing' }), null);
  userScope({ reticleIds: [] });
  assert.equal(await resolveRifleOptic({ id: 'r', scopeId: 'user-scope-1' }), null);
  userScope({ reticleIds: ['gone'] });
  assert.equal(await resolveRifleOptic({ id: 'r', scopeId: 'user-scope-1' }), null);
});

test('the optic key changes with the rifle, its scope and its reticle', () => {
  assert.equal(rifleOpticKey(null), '');
  assert.equal(rifleOpticKey({ id: 'a' }), '');
  const a = rifleOpticKey({ id: 'a', scopeId: 's', reticleId: 'x' });
  assert.notEqual(a, rifleOpticKey({ id: 'a', scopeId: 's', reticleId: 'y' }));
  assert.notEqual(a, rifleOpticKey({ id: 'b', scopeId: 's', reticleId: 'x' }));
});

test('the scope view prefs round-trip and default to off / hold', () => {
  assert.equal(prefs.isScopeViewOn(), false);
  prefs.setScopeViewOn(true);
  assert.equal(prefs.isScopeViewOn(), true);
  assert.equal(prefs.getScopeAimMode(), 'hold');
  prefs.setScopeAimMode('dialElevation');
  assert.equal(prefs.getScopeAimMode(), 'dialElevation');
  prefs.setScopeAimMode('nonsense');
  assert.equal(prefs.getScopeAimMode(), 'dialElevation');
  assert.equal(prefs.getScopeRingPosition(), 'auto');
  prefs.setScopeRingPosition('below');
  assert.equal(prefs.getScopeRingPosition(), 'below');
  prefs.setScopeRingPosition('nonsense');
  assert.equal(prefs.getScopeRingPosition(), 'below');
});

test('zoom ring: switching orientation re-places the thumb and ticks along the other axis', () => {
  const optics = { type: 'ffp', zoomMin: 4, zoomMax: 16 };
  const ring = zoomRingSlider({ orientation: 'vertical' });
  ring.setRing(optics, [4, 16], (z) => settleZoom(optics, z), 7);
  const thumb = () => byClass(ring.node, 'zoom-ring-thumb')[0];
  assert.equal(thumb().style.top, '75.000%');
  assert.equal(thumb().style.left, '');
  ring.setOrientation('horizontal');
  assert.equal(ring.getOrientation(), 'horizontal');
  assert.equal(ring.node.getAttribute('aria-orientation'), 'horizontal');
  assert.ok(hasClass('zoom-ring-horizontal')(ring.node) && !hasClass('zoom-ring-vertical')(ring.node));
  assert.equal(thumb().style.left, '25.000%');
  assert.equal(thumb().style.top, '');
  const ticks = byClass(ring.node, 'zoom-ring-tick');
  assert.ok(ticks.length > 0 && ticks.every((tick) => tick.style.left && !tick.style.top));
  assert.equal(ring.getValue(), 7, 'the value survives the switch');
  ring.setOrientation('diagonal');
  assert.equal(ring.getOrientation(), 'horizontal');
});

// A matchMedia stand-in answering each query from `state`, with the
// listeners it was handed, so a test can flip the orientation.
function fakeMedia(state) {
  const listeners = new Set();
  globalThis.matchMedia = (query) => ({
    get matches() { return !!state[query]; },
    addEventListener: (type, fn) => listeners.add(fn),
    removeEventListener: (type, fn) => listeners.delete(fn)
  });
  return { flip: (next) => { Object.assign(state, next); for (const fn of listeners) fn(); }, listeners };
}

test('the scope ring lies below the reticle per its position, the orientation and the mobile chrome', (t) => {
  t.after(() => { delete globalThis.matchMedia; });
  const NARROW = '(max-width: 780px)';
  const PORTRAIT = '(orientation: portrait)';
  const layoutOf = (view) => {
    const main = byClass(view.node, 'scope-view-main')[0];
    const ring = byClass(view.node, 'zoom-ring')[0];
    return { below: hasClass('ring-below')(main), orientation: ring.getAttribute('aria-orientation') };
  };

  // Auto: below on a narrow portrait screen, beside once it turns.
  const media = fakeMedia({ [NARROW]: true, [PORTRAIT]: true });
  let view = scopeView();
  assert.deepEqual(layoutOf(view), { below: true, orientation: 'horizontal' });
  media.flip({ [PORTRAIT]: false });
  assert.deepEqual(layoutOf(view), { below: false, orientation: 'vertical' });
  view.dispose();
  assert.equal(media.listeners.size, 0, 'dispose drops the media listeners');

  // Auto on a wide portrait screen stays beside; Below does not.
  fakeMedia({ [NARROW]: false, [PORTRAIT]: true });
  view = scopeView();
  assert.equal(layoutOf(view).below, false);
  view.dispose();
  view = scopeView({ ringPosition: 'below' });
  assert.equal(layoutOf(view).below, true);
  view.dispose();

  // Below applies in landscape too; Beside never moves.
  fakeMedia({ [NARROW]: true, [PORTRAIT]: false });
  view = scopeView({ ringPosition: 'below' });
  assert.deepEqual(layoutOf(view), { below: true, orientation: 'horizontal' });
  view.dispose();
  fakeMedia({ [NARROW]: true, [PORTRAIT]: true });
  view = scopeView({ ringPosition: 'beside' });
  assert.deepEqual(layoutOf(view), { below: false, orientation: 'vertical' });
  view.dispose();

  // The Range Solver's setting reaches only a view it is passed to: the
  // Printable card's (no ringPosition) stays Automatic.
  prefs.setScopeRingPosition('beside');
  view = scopeView();
  assert.deepEqual(layoutOf(view), { below: true, orientation: 'horizontal' });
  view.dispose();
});

test('ring hidden: no ring, the magnification over the reticle\'s top-left quadrant, pinch and wheel still zoom', async () => {
  prefs.setScopeRingPosition('hidden');
  assert.equal(prefs.getScopeRingPosition(), 'hidden');
  const view = scopeView({ ringPosition: 'hidden' });
  const ringBox = byClass(view.node, 'scope-view-ring')[0];
  const label = byClass(view.node, 'scope-view-zoom-label')[0];
  assert.equal(ringBox.style.display, 'none', 'hidden from the start');
  assert.equal(label.style.display, 'none', 'no label without an optic');

  view.setOptic({ scope: fixedScope({ id: 'ffp-hidden', type: 'ffp', magnificationMin: 2, fovMinRad: 0.06 }), reticle: smallReticle });
  await settle();
  assert.equal(ringBox.style.display, 'none', 'a variable scope keeps the ring hidden');
  assert.equal(label.style.display, '');
  assert.equal(label.textContent, `${view.getZoom()}×`);
  const x = Number(label.getAttribute('x'));
  const y = Number(label.getAttribute('y'));
  assert.ok(x < 500 && y < 500, `top-left quadrant: ${x}, ${y}`);
  assert.ok(Math.hypot(x - 500, y - 500) < 490, 'inside the field');

  const frame = byClass(view.node, 'scope-view-frame')[0];
  const before = view.getZoom();
  fireEvent(frame, 'wheel', { deltaY: 100, deltaMode: 0 });
  await settle();
  assert.ok(view.getZoom() < before, 'the wheel zooms out from the top of the range');
  assert.equal(label.textContent, `${view.getZoom()}×`, 'the label follows');

  view.setOptic({ scope: fixedScope({ id: 'fixed-hidden' }), reticle: smallReticle });
  await settle();
  assert.equal(label.style.display, 'none', 'a fixed scope has no magnification to show');
  view.dispose();
});

test('ring hidden: the Settings choice is offered, labelled in every locale', async () => {
  const hidden = prefs.SCOPE_RING_POSITION_CHOICES.find((c) => c.value === 'hidden');
  assert.ok(hidden);
  for (const loc of ['en', 'de', 'fr', 'it', 'ru']) {
    const { readFileSync } = await import('node:fs');
    const json = JSON.parse(readFileSync(new URL(`../src/locales/${loc}.json`, import.meta.url), 'utf8'));
    assert.ok(json.settings.rangeSolverScopeRingHidden, `${loc} has the label`);
  }
});

test('zoom ring: keys step, leave an SFP calibration snap, and stop at the ends', () => {
  const optics = { type: 'sfp', zoomMin: 4, zoomMax: 16, calibrationZoom: 10 };
  const seen = [];
  const ring = zoomRingSlider({ orientation: 'vertical', onInput: (z) => seen.push(z) });
  ring.setRing(optics, [4, 16], (z) => settleZoom(optics, z), 10);
  assert.equal(ring.getValue(), 10);
  assert.equal(ring.node.getAttribute('aria-valuetext'), '10×');
  fireEvent(ring.node, 'keydown', { key: 'ArrowUp' });
  assert.ok(ring.getValue() > 10.5, `left the snap window upwards: ${ring.getValue()}`);
  fireEvent(ring.node, 'keydown', { key: 'ArrowDown' });
  assert.equal(ring.getValue(), 10, 'stepping back in snaps again');
  fireEvent(ring.node, 'keydown', { key: 'End' });
  assert.equal(ring.getValue(), 16);
  fireEvent(ring.node, 'keydown', { key: 'PageUp' });
  assert.equal(ring.getValue(), 16);
  fireEvent(ring.node, 'keydown', { key: 'Home' });
  assert.equal(ring.getValue(), 4);
  assert.equal(seen.at(-1), 4);
  // The calibration bar is marked.
  assert.equal(byClass(ring.node, 'calibration').length, 1);
  // A fixed scope has no ring.
  ring.setRing({ type: 'fixed', zoomMin: 4, zoomMax: 4 }, null, null, 4);
  assert.equal(ring.node.style.display, 'none');
});

async function mountSolver() {
  const container = makeElement('main');
  const cleanup = rangeSolverView.mount(container);
  await settle(120);
  return { container, cleanup };
}

test('no scope view for a rifle without a scope, even switched on, and no toggle anywhere', async () => {
  prefs.setScopeViewOn(true);
  userRifle();
  saveRifleState({ library: { rifleId: 'user-rifle-1', cartridgeId: 'c1' } });
  const { container, cleanup } = await mountSolver();
  assert.equal(byClass(container, 'scope-view').length, 0, 'the scope cell is not in the pane');
  assert.equal(byClass(container, 'range-solver-scope-toggle').length, 0, 'the toggle moved into the Layout dialog');
  assert.ok(!byClass(container, 'range-solver-readout')[0].className.includes('compact'));
  cleanup();
});

test('a rifle with a scope: switched on in the configuration, the scope view shows above a compact readout with the aiming mark', async () => {
  userRifle({ scopeId: 'sb-pm2-3-20x50', reticleId: 'sb-p4fl' });
  saveRifleState({ library: { rifleId: 'user-rifle-1', cartridgeId: 'c1' } });
  const { container, cleanup } = await mountSolver();
  assert.equal(byClass(container, 'scope-view').length, 0, 'off by default');

  setFireConfig({ scope: true });
  await settle();
  assert.equal(prefs.isScopeViewOn(), true);
  const view = byClass(container, 'scope-view')[0];
  assert.ok(view && !isHidden(view));
  assert.ok(byClass(container, 'fire-pane')[0].className.includes('fire-has-scope'));
  assert.ok(byClass(container, 'range-solver-readout')[0].className.includes('compact'));
  // The default 500 m shot is well inside a 3-20x's field at its highest zoom.
  assert.equal(byClass(view, 'scope-view-mark-ring').length, 1);
  assert.equal(byClass(view, 'scope-view-arrow-head').length, 0);
  assert.ok(byClass(view, 'reticle-shape').length > 0, 'the reticle is drawn');

  setFireConfig({ scope: false });
  await settle();
  assert.equal(byClass(container, 'scope-view').length, 0);
  assert.ok(!byClass(container, 'range-solver-readout')[0].className.includes('compact'));
  cleanup();
});

test('the mode switch is remembered', async () => {
  prefs.setScopeViewOn(true);
  userRifle({ scopeId: 'sb-pm2-3-20x50', reticleId: 'sb-p4fl' });
  saveRifleState({ library: { rifleId: 'user-rifle-1', cartridgeId: 'c1' } });
  const { container, cleanup } = await mountSolver();
  const dial = findAll(container, (n) => n.getAttribute && n.getAttribute('data-mode') === 'dialElevation')[0];
  assert.equal(dial.parentNode.parentNode.className, 'scope-view-corner-left', 'the switch sits in the reticle\'s top-left corner');
  assert.equal(dial.getAttribute('aria-label'), t('rangeSolver.scopeView.mode.dialElevation'));
  assert.equal(dial.textContent || '', '', 'icon only, no text');
  const hold = findAll(container, (n) => n.getAttribute && n.getAttribute('data-mode') === 'hold')[0];
  assert.equal(hold.getAttribute('aria-pressed'), 'true');
  fireEvent(dial, 'click');
  await settle();
  assert.equal(prefs.getScopeAimMode(), 'dialElevation');
  assert.equal(dial.getAttribute('aria-pressed'), 'true');
  assert.equal(hold.getAttribute('aria-pressed'), 'false');
  assert.ok(dial.className.includes('active') && !hold.className.includes('active'));
  cleanup();
});

test('overlay toggles: holdover mark for every reticle, BDC range labels only with BDC marks, wind holds while either is on', async (tc) => {
  // The fake worker never answers: the trajectories fly inline instead.
  const worker = global.Worker;
  delete global.Worker;
  tc.after(() => { global.Worker = worker; });
  prefs.setScopeWindHoldsOn(false);
  prefs.setScopeViewOn(true);
  userRifle({ scopeId: 'sb-pm2-3-20x50', reticleId: 'sb-p4fl' });
  saveRifleState({ library: { rifleId: 'user-rifle-1', cartridgeId: 'c1' } });
  let mounted = await mountSolver();
  await waitFor(() => byClass(mounted.container, 'reticle-shape').length > 0, 'the P4F reticle');
  assert.equal(byClass(mounted.container, 'scope-view-corner-bottom-left')[0].style.display, '', 'the holdover toggle for any reticle');
  assert.equal(byClass(mounted.container, 'scope-view-bdc-toggle')[0].style.display, 'none', 'no BDC marks, no range labels');
  assert.equal(byClass(mounted.container, 'scope-view-wind-toggle')[0].style.display, '', 'wind holds with the holdover mark on');
  mounted.cleanup();

  userRifle({ scopeId: 'element-immersive-5x30-bdc', reticleId: 'element-lpr-1d-bdc' });
  mounted = await mountSolver();
  const { container, cleanup } = mounted;
  await waitFor(() => byClass(container, 'reticle-shape').length > 0, 'the LPR-1D BDC reticle');
  const corner = byClass(container, 'scope-view-corner-bottom-left')[0];
  const holdover = byClass(container, 'scope-view-holdover-toggle')[0];
  const toggle = byClass(container, 'scope-view-bdc-toggle')[0];
  const windToggle = byClass(container, 'scope-view-wind-toggle')[0];
  assert.equal(corner.style.display, '');
  assert.deepEqual([holdover, toggle, windToggle].map((b) => b.parentNode.parentNode), [corner, corner, corner]);
  assert.equal(holdover.getAttribute('aria-label'), t('rangeSolver.scopeView.holdoverMark'));
  assert.equal(toggle.getAttribute('aria-label'), t('rangeSolver.scopeView.bdcOverlay'));
  assert.equal(windToggle.getAttribute('aria-label'), t('rangeSolver.scopeView.windHolds'));
  assert.equal(holdover.getAttribute('aria-pressed'), 'true');
  assert.equal(toggle.getAttribute('aria-pressed'), 'false');
  assert.equal(windToggle.getAttribute('aria-pressed'), 'false');
  assert.equal(byClass(container, 'scope-view-bdc-label').length, 0);
  const windValue = byClass(container, 'scope-view-bdc-wind-value')[0];
  assert.equal(windValue.parentNode, corner);
  assert.equal(windValue.style.display, 'none', 'no reference crosswind while the wind holds are off');

  fireEvent(toggle, 'click');
  await waitFor(() => byClass(container, 'scope-view-bdc-dot').length > 0, 'the BDC overlay\'s trajectories');
  assert.equal(prefs.isScopeBdcOverlayOn(), true);
  assert.equal(toggle.getAttribute('aria-pressed'), 'true');
  assert.equal(byClass(container, 'scope-view-mark-ring').length, 1, 'the ring stays');
  assert.equal(byClass(container, 'scope-view-mark-dot').length, 1, 'and its dot');
  const labels = byClass(container, 'scope-view-bdc-label');
  const dots = byClass(container, 'scope-view-bdc-dot');
  assert.ok(dots.length > 5, String(dots.length));
  assert.ok(labels.length > 1 && labels.length <= dots.length, 'labels that would crowd each other are left out');
  assert.equal(byClass(container, 'scope-view-bdc-wind').length, 0, 'no wind holds with them off');
  assert.equal(windValue.style.display, 'none');

  fireEvent(windToggle, 'click');
  await settle();
  assert.equal(prefs.isScopeWindHoldsOn(), true);
  assert.equal(byClass(container, 'scope-view-bdc-wind').length, 12 * dots.length, 'wind holds on every mark');
  assert.equal(windValue.style.display, '');
  assert.equal(windValue.textContent, '4 m/s', 'the reference crosswind above the toggles');
  assert.equal(windValue.getAttribute('aria-label'), t('rangeSolver.scopeView.bdcReferenceWind', { value: '4 m/s' }));
  const ranges = labels.map((n) => Number(n.textContent));
  assert.ok(ranges.every((r, i) => i === 0 || r > ranges[i - 1]), `ranges grow down the reticle: ${ranges}`);
  assert.equal(ranges[0], 100, 'the centre holds for the zero');

  const dial = findAll(container, (n) => n.getAttribute && n.getAttribute('data-mode') === 'dialElevation')[0];
  fireEvent(dial, 'click');
  await settle();
  const dialed = byClass(container, 'scope-view-bdc-label').map((n) => Number(n.textContent));
  assert.equal(dialed[0], 500, 'dialed, the centre holds for the target');
  assert.ok(dialed[1] > 500);

  fireEvent(toggle, 'click');
  await settle();
  assert.equal(prefs.isScopeBdcOverlayOn(), false);
  assert.equal(byClass(container, 'scope-view-bdc-label').length, 0);
  assert.equal(byClass(container, 'scope-view-mark-ring').length, 1, 'the ring is still there');
  assert.equal(byClass(container, 'scope-view-bdc-dot').length, 1, 'the aiming level\'s hold with no crosswind');
  assert.equal(byClass(container, 'scope-view-bdc-wind').length, 12, 'and its wind holds');
  assert.equal(windValue.style.display, '');

  fireEvent(holdover, 'click');
  await settle();
  assert.equal(prefs.isScopeHoldoverOn(), false);
  assert.equal(byClass(container, 'scope-view-mark-ring').length, 0, 'no aiming mark');
  assert.equal(byClass(container, 'scope-view-bdc-wind').length + byClass(container, 'scope-view-bdc-dot').length, 0, 'nor its wind holds');
  assert.equal(windToggle.style.display, 'none', 'no wind holds to offer');
  assert.equal(windToggle.disabled, true);
  assert.equal(windValue.style.display, 'none');
  assert.equal(prefs.isScopeWindHoldsOn(), true, 'remembered while hidden');
  cleanup();
});

test('holdover mark off: neither the aiming mark nor the off-field arrow', async () => {
  prefs.setScopeHoldoverOn(false);
  const view = scopeView();
  view.setOptic({ scope: fixedScope(), reticle: smallReticle });
  view.setShot({ elevationRad: 0.002, windageRad: 0.001 });
  await settle();
  assert.equal(byClass(view.node, 'scope-view-mark-ring').length, 0);
  view.setShot({ elevationRad: 1, windageRad: 0 });
  await settle();
  assert.equal(byClass(view.node, 'scope-view-arrow-head').length, 0);
  fireEvent(byClass(view.node, 'scope-view-holdover-toggle')[0], 'click');
  await settle();
  assert.equal(byClass(view.node, 'scope-view-arrow-head').length, 1);
});

test('wind holds on the aiming mark\'s level: round its hold with no crosswind, at the target\'s range', async () => {
  const { integrate } = await import('../src/engine/trajectory.js');
  const { holdTable, withReferenceWind } = await import('../src/reticle/bdc-overlay.js');
  const view = scopeView();
  view.setOptic({ scope: fixedScope(), reticle: smallReticle });
  const state = { muzzleVelocity: 840, bc: 0.475, dragModel: 'G1', zeroRange: 100, sightHeightM: 0.05, maxRange: 1500, rangeStep: 5 };
  const still = holdTable(integrate({ ...state, windSpeed: 0, windAngleRad: 0 }).points);
  const reference = holdTable(integrate({ ...state, windSpeed: 4, windAngleRad: Math.PI / 2 }).points);
  assert.equal(view.wantsBdcTables(), true, 'holdover and wind holds on: the trajectory is wanted');
  view.setBdcTables({ still: withReferenceWind(still, reference, 4), referenceSpeed: 4 });
  view.setShot({ elevationRad: 0.002, windageRad: 0, rangeM: 300 });
  await settle();
  const ring = byClass(view.node, 'scope-view-mark-ring')[0];
  const dots = byClass(view.node, 'scope-view-bdc-dot');
  const winds = byClass(view.node, 'scope-view-bdc-wind');
  assert.equal(dots.length, 1);
  assert.equal(winds.length, 12);
  for (const n of [...dots, ...winds]) assert.equal(n.getAttribute('cy'), ring.getAttribute('cy'), 'on the aiming mark\'s level');
  const xs = winds.map((w) => Number(w.getAttribute('cx')));
  const centre = Number(dots[0].getAttribute('cx'));
  assert.equal(xs.filter((x) => x < centre).length, 6);
  assert.equal(xs.filter((x) => x > centre).length, 6);
  assert.equal(byClass(view.node, 'scope-view-bdc-label').length, 0, 'no range labels');

  fireEvent(byClass(view.node, 'scope-view-wind-toggle')[0], 'click');
  await settle();
  assert.equal(byClass(view.node, 'scope-view-bdc-dot').length + byClass(view.node, 'scope-view-bdc-wind').length, 0);
  assert.equal(view.wantsBdcTables(), false);
});

test('wind holds: until first set, they follow the BDC overlay, which drew them before', () => {
  removeCookie('ballistics_range_solver_scope_wind_holds_v1');
  prefs.setScopeBdcOverlayOn(true);
  assert.equal(prefs.isScopeWindHoldsOn(), true);
  prefs.setScopeBdcOverlayOn(false);
  assert.equal(prefs.isScopeWindHoldsOn(), false);
  prefs.setScopeWindHoldsOn(true);
  assert.equal(prefs.isScopeWindHoldsOn(), true);
});

const fixedScope = (overrides = {}) => ({
  ...defaultScopeRecord(), id: 'fixed-1', type: 'fixed', magnificationMin: 4, magnificationMax: 4, fovMaxRad: 0.12, fovMinRad: null, ...overrides
});
const reticleOf = (elements) => ({ illumination: { enabled: false }, elements });
const smallReticle = reticleOf([
  { type: 'dot', x: 0, y: 0, diameter: 0.001 },
  { type: 'hline', x: -0.012, y: 0, endX: 0.012, width: 0.0002 }
]);

test('zoom to reticle: opens at the fit, magnifying the field, labelled, and stepped with − / +', async () => {
  const view = scopeView();
  const corner = byClass(view.node, 'scope-view-corner-bottom-right')[0];
  const button = byClass(view.node, 'scope-view-reticle-zoom-toggle')[0];
  const steps = byClass(view.node, 'scope-view-reticle-zoom-steps')[0];
  const [zoomOut, zoomIn] = steps.childNodes;
  const label = byClass(view.node, 'scope-view-reticle-zoom-value')[0];
  const field = byClass(view.node, 'scope-view-field')[0];
  const canvas = byClass(view.node, 'scope-view-canvas')[0];
  assert.equal(corner.style.display, 'none', 'nothing shown without an optic');

  view.setOptic({ scope: fixedScope(), reticle: smallReticle });
  view.setShot({ elevationRad: 0.02, windageRad: 0 });
  await settle();
  assert.equal(corner.style.display, '');
  assert.equal(button.getAttribute('aria-label'), t('rangeSolver.scopeView.reticleZoom'));
  assert.equal(button.getAttribute('aria-pressed'), 'false');
  assert.equal(label.style.display, 'none');
  assert.equal(steps.style.display, 'none', '− / + only while on');
  assert.equal(field.getAttribute('transform') || '', '');
  assert.equal(byClass(view.node, 'scope-view-mark-ring').length, 1, 'the hold is inside the plain field');

  fireEvent(button, 'click');
  await settle();
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  assert.ok(button.className.includes('active'));
  assert.equal(steps.style.display, '');
  assert.equal(zoomOut.getAttribute('aria-label'), t('rangeSolver.scopeView.reticleZoomOut'));
  assert.equal(zoomIn.getAttribute('aria-label'), t('rangeSolver.scopeView.reticleZoomIn'));
  assert.equal(view.getReticleZoom(), 4.5);
  assert.equal(field.getAttribute('transform'), 'translate(500 500) scale(4.50000) translate(-500 -500)');
  assert.ok(canvas.classList.contains('reticle-zoomed'));
  assert.equal(label.style.display, '');
  assert.equal(label.textContent, t('rangeSolver.scopeView.reticleZoomValue', { nominal: '4×', extra: '4.5×' }));
  assert.equal(byClass(view.node, 'scope-view-mark-ring').length, 0, 'magnified, the hold leaves the view');
  assert.equal(byClass(view.node, 'scope-view-arrow-head').length, 1);

  fireEvent(zoomOut, 'click');
  await settle();
  assert.equal(view.getReticleZoom(), 4);
  assert.equal(label.textContent, t('rangeSolver.scopeView.reticleZoomValue', { nominal: '4×', extra: '4×' }));
  for (let i = 0; i < 3; i++) fireEvent(zoomOut, 'click');
  await settle();
  assert.equal(view.getReticleZoom(), 1);
  assert.equal(zoomOut.disabled, true);
  assert.equal(field.getAttribute('transform') || '', '', '1×: the plain field');
  assert.equal(byClass(view.node, 'scope-view-mark-ring').length, 1);
  for (let i = 0; i < 4; i++) fireEvent(zoomIn, 'click');
  assert.equal(view.getReticleZoom(), 4.5, 'the fit is a stop');
  for (let i = 0; i < 7; i++) fireEvent(zoomIn, 'click');
  await settle();
  assert.equal(view.getReticleZoom(), 10);
  assert.equal(zoomIn.disabled, true);
  assert.equal(zoomOut.disabled, false);

  fireEvent(button, 'click');
  await settle();
  assert.equal(view.getReticleZoom(), 1);
  assert.equal(field.getAttribute('transform') || '', '');
  assert.ok(!canvas.classList.contains('reticle-zoomed'));
  fireEvent(button, 'click');
  assert.equal(view.getReticleZoom(), 10, 'on again: the last setting');
  view.dispose();
});

test('zoom to reticle: any fixed scope, not variable ones; a full reticle opens at 1×; remembered per scope', () => {
  const view = scopeView();
  const corner = byClass(view.node, 'scope-view-corner-bottom-right')[0];
  const button = byClass(view.node, 'scope-view-reticle-zoom-toggle')[0];
  const variable = { ...fixedScope({ id: 'ffp-1', type: 'ffp', magnificationMin: 2, fovMinRad: 0.06 }) };
  view.setOptic({ scope: variable, reticle: smallReticle });
  assert.equal(corner.style.display, 'none');
  const full = reticleOf([{ type: 'dot', x: 0, y: 0.055, diameter: 0.001 }]);
  view.setOptic({ scope: fixedScope({ id: 'fixed-2' }), reticle: full });
  assert.equal(corner.style.display, '');
  fireEvent(button, 'click');
  assert.equal(view.getReticleZoom(), 1);

  const bars = reticleOf([{ type: 'vbar', x: 0, y: 0.01, endY: 0.06, nominalWidth: 0.004, endWidth: 0.001, thinningLength: 0.01 }]);
  view.setOptic({ scope: fixedScope({ id: 'fixed-3' }), reticle: bars });
  fireEvent(button, 'click');
  assert.equal(view.getReticleZoom(), 5, 'thinning bars only: the unfitted default');
  view.setOptic({ scope: fixedScope({ id: 'fixed-4' }), reticle: smallReticle });
  assert.equal(view.getReticleZoom(), 1, 'another scope starts off');
  view.setOptic({ scope: fixedScope({ id: 'fixed-3' }), reticle: bars });
  assert.equal(view.getReticleZoom(), 5, 'and the first is remembered');
  view.dispose();
});

// A wheel event over the square: whether its default (the page's scroll)
// was prevented.
function wheel(node, deltaY, extra = {}) {
  let prevented = false;
  fireEvent(node, 'wheel', { deltaY, deltaMode: 0, preventDefault: () => { prevented = true; }, ...extra });
  return prevented;
}
function pinch(node, from, to) {
  fireEvent(node, 'pointerdown', { pointerId: 1, pointerType: 'touch', clientX: 100, clientY: 100 });
  fireEvent(node, 'pointerdown', { pointerId: 2, pointerType: 'touch', clientX: 100 + from, clientY: 100 });
  fireEvent(node, 'pointermove', { pointerId: 2, pointerType: 'touch', clientX: 100 + to, clientY: 100 });
  fireEvent(node, 'pointerup', { pointerId: 2 });
  fireEvent(node, 'pointerup', { pointerId: 1 });
}

test('wheel: a tenth a notch, away zooming in; lines and pages count as px; a flick is capped; a trackpad pinch scales', () => {
  const near = (a, b) => Math.abs(a - b) < 1e-12;
  assert.ok(near(wheelZoomDelta({ deltaY: -100 }), 0.1));
  assert.ok(near(wheelZoomDelta({ deltaY: 100 }), -0.1));
  assert.ok(near(wheelZoomDelta({ deltaY: -25 }), 0.025), 'a smaller delta in proportion');
  assert.ok(near(wheelZoomDelta({ deltaY: 3, deltaMode: 1 }), -0.1), 'three lines: a notch');
  assert.ok(near(wheelZoomDelta({ deltaY: 1, deltaMode: 2 }), -0.2), 'a page: capped');
  assert.ok(near(wheelZoomDelta({ deltaY: -5000 }), 0.2), 'a flick: capped');
  assert.equal(wheelZoomDelta({ deltaY: 0 }), 0);
  assert.ok(pinchWheelFactor({ deltaY: -10, ctrlKey: true }) > 1.1 && pinchWheelFactor({ deltaY: 10, ctrlKey: true }) < 1);
});

test('wheel steps: linear, stopping on a whole zoom they would jump over, at the ends, and off a snap', () => {
  const range = [3.995, 16];
  const near = (a, b) => Math.abs(a - b) < 1e-9;
  assert.ok(near(wheelStepZoom(4.2, 0.1, { range }), 4.3));
  assert.ok(near(wheelStepZoom(9.2, 0.1, { range }), 9.3), 'the same step at any zoom');
  assert.equal(wheelStepZoom(9.97, 0.1, { range }), 10, 'a whole zoom jumped over is where it stops');
  assert.equal(wheelStepZoom(10.03, -0.1, { range }), 10);
  assert.ok(near(wheelStepZoom(10, 0.1, { range }), 10.1), 'and it leaves it again');
  assert.equal(wheelStepZoom(9, 0.1, { range }) > 9, true);
  let z = 4;
  for (let i = 0; i < 10; i++) z = wheelStepZoom(z, 0.1, { range });
  assert.equal(z, 5, 'ten notches from a whole zoom land on the next, no float drift');
  assert.equal(wheelStepZoom(15.95, 0.1, { range }), 16);
  assert.equal(wheelStepZoom(4.05, -0.1, { range }), 4, 'a whole zoom first');
  assert.equal(wheelStepZoom(4, -0.1, { range }), 3.995, 'then the range\'s end');
  const optics = { type: 'sfp', zoomMin: 3.995, zoomMax: 16, calibrationZoom: 10 };
  const settle = (v) => settleZoom(optics, v);
  assert.ok(near(wheelStepZoom(10, 0.1, { range, settle }), 10.6), 'a notch leaves the calibration snap');
  assert.equal(wheelStepZoom(10.6, -0.1, { range, settle }), 10, 'and one back falls into it');
  assert.equal(wheelStepZoom(8, 0.5, { range: null }), 8, 'nothing to step');
});

test('pinch and wheel zoom a variable scope\'s ring, within its range, past an SFP calibration snap, the ring following', () => {
  const view = scopeView();
  const square = byClass(view.node, 'scope-view-frame')[0];
  const ringNode = byClass(view.node, 'zoom-ring')[0];
  assert.equal(wheel(square, -100), false, 'without an optic the page scrolls');
  const sfp = fixedScope({
    id: 'sfp-1', type: 'sfp', magnificationMin: 4, magnificationMax: 16, fovMinRad: 0.03, calibrationZoom: 10
  });
  view.setOptic({ scope: sfp, reticle: smallReticle });
  assert.equal(view.getZoom(), 10);

  assert.equal(wheel(square, -100), true);
  assert.ok(Math.abs(view.getZoom() - 10.6) < 1e-9, `a notch leaves the snap: ${view.getZoom()}`);
  wheel(square, -100);
  assert.ok(Math.abs(view.getZoom() - 10.7) < 1e-9, 'then a tenth a notch');
  assert.equal(ringNode.getAttribute('aria-valuenow'), '10.70', 'the ring follows');
  assert.equal(rangeSolverScopeSettings.zoomFor('sfp-1'), view.getZoom(), 'and it is remembered');
  for (let i = 0; i < 3; i++) wheel(square, -100);
  assert.equal(view.getZoom(), 11, 'stopping on a whole zoom');

  const [lo, hi] = ['aria-valuemin', 'aria-valuemax'].map((name) => Number(ringNode.getAttribute(name)));
  for (let i = 0; i < 100; i++) wheel(square, -100);
  assert.equal(view.getZoom().toFixed(2), hi.toFixed(2), 'the ring\'s top');
  wheel(square, 100);
  assert.ok(Math.abs(view.getZoom() - (hi - 0.1)) < 1e-9, 'and straight back down, a notch at a time');
  for (let i = 0; i < 200; i++) wheel(square, 100);
  assert.equal(view.getZoom().toFixed(2), lo.toFixed(2), 'the ring\'s bottom');
  const bottom = view.getZoom();

  pinch(square, 100, 200);
  assert.ok(Math.abs(view.getZoom() - 2 * bottom) < 1e-9, 'spreading two fingers twice as far doubles it');
  pinch(square, 100, 25);
  assert.equal(view.getZoom(), bottom);
  pinch(square, 100, 1000);
  assert.equal(view.getZoom().toFixed(2), hi.toFixed(2));
  view.dispose();
});

test('pinch and wheel zoom a fixed scope only in zoom to reticle, within its range', async () => {
  const view = scopeView();
  const square = byClass(view.node, 'scope-view-frame')[0];
  const button = byClass(view.node, 'scope-view-reticle-zoom-toggle')[0];
  view.setOptic({ scope: fixedScope({ id: 'fixed-gesture' }), reticle: smallReticle });
  assert.equal(wheel(square, -100), false, 'zoom to reticle off: the page scrolls');
  pinch(square, 100, 200);
  assert.equal(view.getZoom(), 4);
  assert.equal(view.getReticleZoom(), 1);

  fireEvent(button, 'click');
  assert.equal(view.getReticleZoom(), 4.5);
  pinch(square, 100, 200);
  assert.ok(Math.abs(view.getReticleZoom() - 9) < 1e-9);
  assert.equal(view.getZoom(), 4, 'the scope\'s own power stays');
  assert.equal(wheel(square, -100), true);
  assert.ok(Math.abs(view.getReticleZoom() - 9.1) < 1e-9, 'a tenth a notch');
  for (let i = 0; i < 10; i++) wheel(square, -100);
  assert.equal(view.getReticleZoom(), 10);
  for (let i = 0; i < 100; i++) wheel(square, 100);
  assert.equal(view.getReticleZoom(), 1);
  await settle();
  const field = byClass(view.node, 'scope-view-field')[0];
  assert.equal(field.getAttribute('transform') || '', '');
  assert.deepEqual(rangeSolverScopeSettings.reticleZoomFor('fixed-gesture'), { on: true, zoom: 1 });
  view.dispose();
});

test('the overlay colour: Auto is vermillion, blue on a reticle lit red or amber; a fixed choice is that colour', () => {
  const { reticleOverlayHex, getReticleOverlayColor, getReticleOverlayShape } = prefs;
  assert.equal(getReticleOverlayColor(), 'auto');
  assert.equal(getReticleOverlayShape(), 'dots');
  assert.equal(reticleOverlayHex('auto', undefined), '#D55E00');
  assert.equal(reticleOverlayHex('auto', { enabled: false, colour: 'red' }), '#D55E00', 'unlit');
  assert.equal(reticleOverlayHex('auto', { enabled: true, colour: 'red' }), '#0072B2');
  assert.equal(reticleOverlayHex('auto', { enabled: true, colour: 'amber' }), '#0072B2');
  assert.equal(reticleOverlayHex('auto', { enabled: true, colour: 'green' }), '#D55E00');
  assert.equal(reticleOverlayHex('vermillion', { enabled: true, colour: 'red' }), '#D55E00');
  assert.equal(reticleOverlayHex('blue', undefined), '#0072B2');
  prefs.setReticleOverlayColor('nonsense');
  assert.equal(getReticleOverlayColor(), 'auto');
});

test('the scope view takes its overlay colour per reticle', async () => {
  const lit = (colour) => ({ illumination: { enabled: true, colour }, elements: smallReticle.elements });
  let view = scopeView();
  view.setOptic({ scope: fixedScope(), reticle: smallReticle });
  assert.equal(view.node.style.getPropertyValue('--scope-mark'), '#D55E00');
  view.setOptic({ scope: fixedScope({ id: 'fixed-2' }), reticle: lit('amber') });
  assert.equal(view.node.style.getPropertyValue('--scope-mark'), '#0072B2');
  prefs.setReticleOverlayColor('vermillion');
  view = scopeView();
  view.setOptic({ scope: fixedScope(), reticle: lit('red') });
  assert.equal(view.node.style.getPropertyValue('--scope-mark'), '#D55E00');
});

test('hashes: the aiming mark\'s centre is a cross; the BDC overlay draws crosses and upright hashes, the reference\'s longer and thicker', async () => {
  const { integrate } = await import('../src/engine/trajectory.js');
  const { holdTable, withReferenceWind } = await import('../src/reticle/bdc-overlay.js');
  prefs.setReticleOverlayShape('hashes');
  const view = scopeView();
  const reticle = reticleOf([...smallReticle.elements, { type: 'bdc', x: 0, y: 0 }, { type: 'bdc', x: 0, y: 0.004 }]);
  view.setOptic({ scope: fixedScope(), reticle });
  view.setShot({ elevationRad: 0.002, windageRad: 0.001 });
  await settle();
  assert.equal(byClass(view.node, 'scope-view-mark-ring').length, 1, 'with its ring');
  assert.equal(byClass(view.node, 'scope-view-mark-cross').length, 1);
  assert.equal(byClass(view.node, 'scope-view-mark-dot').length, 0);

  const state = { muzzleVelocity: 840, bc: 0.475, dragModel: 'G1', zeroRange: 100, sightHeightM: 0.05, maxRange: 1500, rangeStep: 5 };
  const still = holdTable(integrate({ ...state, windSpeed: 0, windAngleRad: 0 }).points);
  const reference = holdTable(integrate({ ...state, windSpeed: 4, windAngleRad: Math.PI / 2 }).points);
  view.setBdcTables({ still: withReferenceWind(still, reference, 4), referenceSpeed: 4 });
  fireEvent(byClass(view.node, 'scope-view-bdc-toggle')[0], 'click');
  await settle();
  assert.equal(byClass(view.node, 'scope-view-mark-ring').length, 1, 'the ring stays with the overlay on');
  assert.equal(byClass(view.node, 'scope-view-mark-cross').length, 1);
  assert.equal(byClass(view.node, 'scope-view-bdc-cross').length, 2);
  const hashes = byClass(view.node, 'scope-view-bdc-hash');
  assert.equal(hashes.length, 24);
  assert.equal(byClass(view.node, 'scope-view-bdc-dot').length + byClass(view.node, 'scope-view-bdc-wind').length, 0, 'no dots');
  const strokes = [...new Set(hashes.map((h) => Number(h.getAttribute('stroke-width'))))].sort((a, b) => a - b);
  assert.equal(strokes.length, 2, 'two weights');
  const length = (h) => { const m = h.getAttribute('d').match(/M[-\d.]+ ([-\d.]+)V([-\d.]+)/); return Number(m[2]) - Number(m[1]); };
  const thick = hashes.filter((h) => Number(h.getAttribute('stroke-width')) === strokes[1]);
  const thin = hashes.filter((h) => Number(h.getAttribute('stroke-width')) === strokes[0]);
  assert.equal(thick.length, 4, 'the reference, either side, on both rows');
  assert.ok(length(thick[0]) > length(thin[0]), 'the reference\'s longer');
  const tops = new Set(hashes.map((h) => h.getAttribute('d').match(/M[-\d.]+ ([-\d.]+)V/)[1]));
  const crossCentres = new Set(byClass(view.node, 'scope-view-bdc-cross').map((c) => c.getAttribute('d').match(/M[-\d.]+ ([-\d.]+)H/)[1]));
  assert.deepEqual([...tops].sort(), [...crossCentres].sort(), 'the hashes hang from the levels the crosses are centred on');
  assert.equal(byClass(view.node, 'scope-view-bdc-label').length > 0, true);
});

test('the leads: in Hold to both axes; in Dial elevation none back to the centre along the horizontal axis', async () => {
  const leads = (view) => byClass(view.node, 'scope-view-lead');
  prefs.setScopeAimMode('hold');
  let view = scopeView();
  view.setOptic({ scope: fixedScope({ id: 'fixed-leads' }), reticle: smallReticle });
  view.setShot({ elevationRad: 0.01, windageRad: 0.008 });
  await settle();
  assert.equal(leads(view).length, 2);

  prefs.setScopeAimMode('dialElevation');
  view = scopeView();
  view.setOptic({ scope: fixedScope({ id: 'fixed-leads' }), reticle: smallReticle });
  view.setShot({ elevationRad: 0.01, windageRad: 0.008 });
  await settle();
  assert.equal(byClass(view.node, 'scope-view-mark-ring').length, 1, 'the mark is drawn');
  assert.equal(leads(view).length, 0);
  assert.equal(byClass(view.node, 'scope-view-lead-halo').length, 0);
});

test('BDC labels crowding each other shrink to fit, down to 75 %, before any is left out', async () => {
  const { integrate } = await import('../src/engine/trajectory.js');
  const { holdTable, withReferenceWind } = await import('../src/reticle/bdc-overlay.js');
  const state = { muzzleVelocity: 840, bc: 0.475, dragModel: 'G1', zeroRange: 100, sightHeightM: 0.05, maxRange: 2000, rangeStep: 5 };
  const still = holdTable(integrate({ ...state, windSpeed: 0, windAngleRad: 0 }).points);
  const reference = holdTable(integrate({ ...state, windSpeed: 4, windAngleRad: Math.PI / 2 }).points);
  const tables = { still: withReferenceWind(still, reference, 4), referenceSpeed: 4 };
  prefs.setScopeBdcOverlayOn(true);
  prefs.setBdcRangeDisplay('below');
  // A 4x fixed scope with a 0.12 rad field: 490 drawing units over 0.06 rad,
  // so the labels' full pitch (36 x 1.1) is about 4.85 mrad of rows.
  async function labelsAt(spacingMrad, id) {
    const view = scopeView();
    const levels = [0, 1, 2, 3].map((i) => mradToRad(i * spacingMrad));
    view.setOptic({ scope: fixedScope({ id }), reticle: reticleOf([...smallReticle.elements, ...levels.map((y) => ({ type: 'bdc', x: 0, y }))]) });
    view.setShot({ elevationRad: 0.002, windageRad: 0 });
    view.setBdcTables(tables);
    await settle();
    return byClass(view.node, 'scope-view-bdc-label').map((n) => Number(n.getAttribute('font-size')));
  }
  const wide = await labelsAt(6, 'fixed-labels-wide');
  assert.deepEqual(wide, [36, 36, 36, 36], 'room enough: full size');
  const medium = await labelsAt(4, 'fixed-labels-medium');
  assert.equal(medium.length, 4, 'shrunk, every label still shown');
  assert.ok(medium[0] < 36 && medium[0] > 27, String(medium[0]));
  assert.ok(medium.every((size) => size === medium[0]), 'all at one size');
  const tight = await labelsAt(2, 'fixed-labels-tight');
  assert.ok(tight.length < 4 && tight.length > 0, `some left out: ${tight.length}`);
  assert.ok(tight.every((size) => size === 27), 'only at 75 %');
});

test('Callout: each number level with its mark, a leader each (but one on its own row\'s holds), crossing no other leader, number or wind hold at any zoom', async () => {
  const { integrate } = await import('../src/engine/trajectory.js');
  const { holdTable, withReferenceWind } = await import('../src/reticle/bdc-overlay.js');
  const { loadScope } = await import('../src/scopes.js');
  const { loadReticle } = await import('../src/reticles.js');
  prefs.setScopeBdcOverlayOn(true);
  const state = { muzzleVelocity: 790, bc: 0.243, dragModel: 'G7', zeroRange: 100, sightHeightM: 0.05, maxRange: 2000, rangeStep: 5 };
  const still = holdTable(integrate({ ...state, windSpeed: 0, windAngleRad: 0 }).points);
  const reference = holdTable(integrate({ ...state, windSpeed: 4, windAngleRad: Math.PI / 2 }).points);
  const scope = await loadScope('element-immersive-5x30-bdc');
  const reticle = await loadReticle('element-lpr-1d-bdc');
  prefs.setBdcRangeDisplay('callout');
  const view = scopeView();
  view.setOptic({ scope: { ...scope, id: 'callouts-scope' }, reticle });
  view.setShot({ elevationRad: 0.004, windageRad: 0.001 });
  view.setBdcTables({ still: withReferenceWind(still, reference, 4), referenceSpeed: 4 });
  const points = (d) => [...d.matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)].map((m) => ({ x: Number(m[1]), y: Number(m[2]) }));
  const side = (p, q, r) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const cross = (a, b, c, d) => side(c, d, a) * side(c, d, b) < 0 && side(a, b, c) * side(a, b, d) < 0;
  const hitsBox = (p, q, box) => {
    for (let i = 0; i <= 50; i++) {
      const x = p.x + ((q.x - p.x) * i) / 50, y = p.y + ((q.y - p.y) * i) / 50;
      if (x > box.x0 && x < box.x1 && y > box.y0 && y < box.y1) return true;
    }
    return false;
  };
  const crossings = () => {
    const leaders = byClass(view.node, 'scope-view-bdc-leader').map((n) => points(n.getAttribute('d')));
    const labels = byClass(view.node, 'scope-view-bdc-label');
    const boxes = labels.map((n) => {
      const size = Number(n.getAttribute('font-size')), x = Number(n.getAttribute('x')), base = Number(n.getAttribute('y'));
      const half = (n.textContent.length * 0.6 * size) / 2;
      return { x0: x - half, x1: x + half, y0: base - 0.72 * size, y1: base };
    });
    // The overlay's holds as drawn (wind dots and marks' dots), a leader's
    // own mark's dot — where it starts — aside.
    const holds = byClass(view.node, 'scope-view-bdc-wind').concat(byClass(view.node, 'scope-view-bdc-dot')).map((c) => {
      const x = Number(c.getAttribute('cx')), y = Number(c.getAttribute('cy')), r = Number(c.getAttribute('r'));
      return { x0: x - r, x1: x + r, y0: y - r, y1: y + r };
    });
    // Each leader's own number: the one its end is up against. A number
    // without a leader sits on its own row's holds.
    const near = (p, b) => Math.hypot(Math.max(b.x0 - p.x, 0, p.x - b.x1), Math.max(b.y0 - p.y, 0, p.y - b.y1));
    const own = leaders.map((a) => {
      const end = a[a.length - 1];
      return boxes.reduce((best, b, j) => (near(end, b) < near(end, boxes[best]) ? j : best), 0);
    });
    assert.equal(new Set(own).size, leaders.length, 'one leader per number at most');
    boxes.forEach((box, j) => {
      if (own.includes(j)) return;
      const y = (box.y0 + box.y1) / 2;
      const rowEnd = Math.max(...holds.filter((h) => h.y0 <= y && h.y1 >= y).map((h) => h.x1));
      assert.ok(box.x0 <= rowEnd + 12, `${labels[j].textContent} has no leader but is clear of its row`);
    });
    let n = 0;
    for (const a of leaders) {
      const start = a[0];
      const others = holds.filter((h) => !(start.x >= h.x0 && start.x <= h.x1 && start.y >= h.y0 && start.y <= h.y1));
      for (let s = 1; s < a.length; s++) for (const h of others) if (hitsBox(a[s - 1], a[s], h)) n += 1;
    }
    leaders.forEach((a, i) => {
      for (let s = 1; s < a.length; s++) {
        leaders.forEach((b, j) => {
          if (j <= i) return;
          for (let t = 1; t < b.length; t++) if (cross(a[s - 1], a[s], b[t - 1], b[t])) n += 1;
        });
        boxes.forEach((box, j) => { if (j !== own[i] && hitsBox(a[s - 1], a[s], box)) n += 1; });
      }
    });
    return { n, count: labels.length };
  };
  const zoomButton = byClass(view.node, 'scope-view-reticle-zoom-toggle')[0];
  const zoomIn = byClass(view.node, 'scope-view-reticle-zoom-steps')[0].childNodes[1];
  fireEvent(zoomButton, 'click');
  const firstLegs = { upright: 0, diagonal: 0 };
  for (let step = 0; step <= 6; step++) {
    await settle();
    const { n, count } = crossings();
    assert.ok(count > 5, `${view.getReticleZoom().toFixed(1)}x: ${count} numbers`);
    assert.equal(n, 0, `${view.getReticleZoom().toFixed(1)}x: ${n} crossings`);
    // Leaving their mark, leaders go at 45 degrees rather than straight up
    // or down — but where 45 degrees would run into a hold of the overlay.
    const markXs = byClass(view.node, 'scope-view-bdc-dot').map((d) => Number(d.getAttribute('cx')));
    const holdBoxes = byClass(view.node, 'scope-view-bdc-wind').concat(byClass(view.node, 'scope-view-bdc-dot')).map((h) => {
      const x = Number(h.getAttribute('cx')), y = Number(h.getAttribute('cy')), r = Number(h.getAttribute('r')) + 1;
      return { x0: x - r, x1: x + r, y0: y - r, y1: y + r };
    });
    for (const [a, b] of byClass(view.node, 'scope-view-bdc-leader').map((l) => points(l.getAttribute('d')))) {
      if (!markXs.some((m) => Math.abs(m - a.x) < 0.5) || Math.abs(b.y - a.y) < 1e-6) continue;
      if (Math.abs(b.x - a.x) > 1e-6) { firstLegs.diagonal += 1; continue; }
      firstLegs.upright += 1;
      const diagonal = { x: a.x + Math.abs(b.y - a.y), y: b.y };
      const blocked = holdBoxes.some((h) => !(a.x >= h.x0 && a.x <= h.x1 && a.y >= h.y0 && a.y <= h.y1) && hitsBox(a, diagonal, h));
      assert.ok(blocked, `${view.getReticleZoom().toFixed(1)}x: straight up where 45 degrees was clear`);
    }
    fireEvent(zoomIn, 'click');
  }
  assert.ok(firstLegs.diagonal > 0, JSON.stringify(firstLegs));
  await settle();
  // Zoomed in, some leaders start at their mark, the rest at their row's end.
  const markXs = byClass(view.node, 'scope-view-bdc-dot').map((d) => Number(d.getAttribute('cx')));
  const starts = byClass(view.node, 'scope-view-bdc-leader').map((n) => points(n.getAttribute('d'))[0].x);
  const fromMark = starts.filter((x) => markXs.some((m) => Math.abs(m - x) < 0.5)).length;
  assert.ok(fromMark > 0 && fromMark < starts.length, `${fromMark} of ${starts.length} from the mark`);
  // Every number sits level with its mark's dot.
  const dots = byClass(view.node, 'scope-view-bdc-dot').map((n) => Number(n.getAttribute('cy')));
  for (const label of byClass(view.node, 'scope-view-bdc-label')) {
    const centre = Number(label.getAttribute('y')) - (0.72 * Number(label.getAttribute('font-size'))) / 2;
    assert.ok(dots.some((y) => Math.abs(y - centre) < 0.5), `level: ${centre}`);
  }
  const [outside] = byClass(view.node, 'reticle-outside');
  assert.equal(outside.tagName.toLowerCase(), 'circle', 'black only round the field: the square\'s corners are the pane\'s');
  assert.equal(byClass(view.node, 'off-glass').length, 0, 'every number outlined alike');
});

test('Upwind: each range beside its mark on the side the wind comes from (the right with none), that side\'s wind holds left out', async () => {
  const { integrate } = await import('../src/engine/trajectory.js');
  const { holdTable, withReferenceWind } = await import('../src/reticle/bdc-overlay.js');
  const state = { muzzleVelocity: 840, bc: 0.475, dragModel: 'G1', zeroRange: 100, sightHeightM: 0.05, maxRange: 2000, rangeStep: 5 };
  const still = holdTable(integrate({ ...state, windSpeed: 0, windAngleRad: 0 }).points);
  const reference = holdTable(integrate({ ...state, windSpeed: 4, windAngleRad: Math.PI / 2 }).points);
  prefs.setScopeBdcOverlayOn(true);
  prefs.setBdcRangeDisplay('upwind');
  const reticle = reticleOf([...smallReticle.elements, { type: 'bdc', x: 0, y: 0 }, { type: 'bdc', x: 0, y: mradToRad(5) }]);
  for (const [crosswindMs, side] of [[3, 1], [-3, -1], [0, 1]]) {
    const view = scopeView();
    view.setOptic({ scope: fixedScope({ id: `upwind-${crosswindMs}` }), reticle });
    view.setShot({ elevationRad: 0.002, windageRad: 0, crosswindMs });
    view.setBdcTables({ still: withReferenceWind(still, reference, 4), referenceSpeed: 4 });
    await settle();
    const dots = byClass(view.node, 'scope-view-bdc-dot');
    const labels = byClass(view.node, 'scope-view-bdc-label');
    assert.equal(labels.length, 2, String(crosswindMs));
    assert.equal(byClass(view.node, 'scope-view-bdc-leader').length, 0, 'no leaders');
    for (const [i, label] of labels.entries()) {
      const cx = Number(dots[i].getAttribute('cx'));
      assert.equal(label.getAttribute('text-anchor'), side > 0 ? 'start' : 'end');
      assert.ok(Math.sign(Number(label.getAttribute('x')) - cx) === side, `${crosswindMs}: label side`);
    }
    // Per row: the six holds on the far side drawn, none on the label's.
    const cxs = dots.map((d) => Number(d.getAttribute('cx')));
    const winds = byClass(view.node, 'scope-view-bdc-wind').map((w) => Number(w.getAttribute('cx')));
    assert.equal(winds.length, 12, `${crosswindMs}: winds`);
    assert.ok(winds.every((x) => cxs.some((c) => Math.sign(x - c) === -side)), `${crosswindMs}: only the far side`);
  }
});

// ---- The target ----

const plate = { widthM: 0.4, heightM: 0.6, aimXM: 0.2, aimYM: 0.1 };
const targetRect = (view) => {
  const layer = byClass(view.node, 'scope-view-target')[0];
  if (layer.style.display === 'none') return null;
  const n = layer.childNodes[0];
  const [x, y, width, height] = ['x', 'y', 'width', 'height'].map((k) => Number(n.getAttribute(k)));
  return { x, y, width, height, aimX: x + width / 2, aimY: y + height / 6 };
};
async function withTarget(scope, shot = { elevationRad: 0.002, windageRad: 0.001, rangeM: 100 }) {
  prefs.setScopeTargetOn(true);
  const view = scopeView({ target: true });
  view.setOptic({ scope, reticle: smallReticle });
  view.setTarget(plate);
  view.setShot(shot);
  await settle();
  return view;
}
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 0.05, `${what}: ${a} vs ${b}`);

test('the target is to scale for its range, its point of aim on the aiming point in every mode', async () => {
  const view = await withTarget(fixedScope({ id: 'fixed-target' }));
  const rect = targetRect(view);
  const ring = byClass(view.node, 'scope-view-mark-ring')[0];
  near(rect.aimX, Number(ring.getAttribute('cx')), 'aim x');
  near(rect.aimY, Number(ring.getAttribute('cy')), 'aim y');
  // 0.4 m at 100 m is 4 mrad, twice the 2 mrad elevation hold.
  near(rect.width, 2 * (rect.aimY - 500), 'width');
  near(rect.height, 1.5 * rect.width, 'height');

  const mode = (m) => findAll(view.node, (n) => n.getAttribute?.('data-mode') === m)[0];
  fireEvent(mode('dialElevation'), 'click');
  await settle();
  near(targetRect(view).aimX, rect.aimX, 'windage held');
  near(targetRect(view).aimY, 500, 'elevation dialed');
  fireEvent(mode('dialElevation'), 'click');
  await settle();
  assert.equal(prefs.getScopeAimMode(), 'dial', 'both buttons off');
  assert.deepEqual(['hold', 'dialElevation'].map((m) => mode(m).getAttribute('aria-pressed')), ['false', 'false']);
  near(targetRect(view).aimX, 500, 'windage dialed');
  near(targetRect(view).aimY, 500, 'elevation dialed');

  view.setShot({ elevationRad: 0.002, windageRad: 0.001, rangeM: 200 });
  await settle();
  near(targetRect(view).width, rect.width / 2, 'half the size at twice the range');
  view.setShot(null);
  await settle();
  assert.equal(targetRect(view), null, 'nothing without a solution');
});

test('the target grows with the zoom, on a first and a second focal plane scope', async () => {
  for (const type of ['ffp', 'sfp']) {
    const scope = {
      ...defaultScopeRecord(), id: `zoom-${type}`, type, magnificationMin: 5, magnificationMax: 20, calibrationZoom: 20,
      fovMaxRad: fieldOfViewAngle(8, 100), fovMinRad: fieldOfViewAngle(2, 100)
    };
    const width = async (zoom) => {
      rangeSolverScopeSettings.setZoomFor(scope.id, zoom);
      const view = await withTarget(scope);
      assert.equal(view.getZoom(), zoom);
      return targetRect(view).width;
    };
    const low = await width(8);
    const high = await width(16);
    assert.ok(Math.abs(high / low - 2) < 0.01, `${type}: ${low} → ${high}`);
  }
});

test('the target\'s button hides it and is remembered; a view that doesn\'t offer it has neither', async () => {
  const view = await withTarget(fixedScope({ id: 'fixed-target' }));
  const button = byClass(view.node, 'scope-view-target-toggle')[0];
  assert.equal(button.parentNode.className, 'scope-view-corner', 'top right');
  assert.equal(button.getAttribute('aria-pressed'), 'true');
  fireEvent(button, 'click');
  await settle();
  assert.equal(targetRect(view), null);
  assert.equal(prefs.isScopeTargetOn(), false);
  prefs.setScopeTargetOn(true);
  const other = scopeView();
  other.setOptic({ scope: fixedScope(), reticle: smallReticle });
  assert.equal(byClass(other.node, 'scope-view-target').length + byClass(other.node, 'scope-view-target-toggle').length, 0);
});

test('windage dialed moves the wind holds across by it', async () => {
  const { integrate } = await import('../src/engine/trajectory.js');
  const { holdTable, withReferenceWind } = await import('../src/reticle/bdc-overlay.js');
  const state = { muzzleVelocity: 840, bc: 0.475, dragModel: 'G1', zeroRange: 100, sightHeightM: 0.05, maxRange: 1500, rangeStep: 5 };
  const still = holdTable(integrate({ ...state, windSpeed: 0, windAngleRad: 0 }).points);
  const reference = holdTable(integrate({ ...state, windSpeed: 4, windAngleRad: Math.PI / 2 }).points);
  const view = scopeView();
  view.setOptic({ scope: fixedScope(), reticle: smallReticle });
  view.setBdcTables({ still: withReferenceWind(still, reference, 4), referenceSpeed: 4 });
  view.setShot({ elevationRad: 0.002, windageRad: 0.003, rangeM: 300 });
  await settle();
  const dotX = () => Number(byClass(view.node, 'scope-view-bdc-dot')[0].getAttribute('cx'));
  const markX = () => Number(byClass(view.node, 'scope-view-mark-ring')[0].getAttribute('cx'));
  const before = dotX() - markX();
  fireEvent(findAll(view.node, (n) => n.getAttribute?.('data-mode') === 'hold')[0], 'click');
  await settle();
  near(markX(), 500, 'the mark at the centre');
  near(dotX() - markX(), before, 'the holds keep their place round the mark');
});

test('the Range Solver draws the selected target\'s own shape, else the default', async () => {
  const { saveUserLocation, deleteUserLocation } = await import('../src/location-library.js');
  const { saveRangeSolverLocationState, saveRangeSolverTargetState } = await import('../src/range-solver-state.js');
  prefs.setScopeTargetOn(true);
  prefs.setScopeViewOn(true);
  userRifle({ scopeId: 'sb-pm2-3-20x50', reticleId: 'sb-p4fl' });
  saveRifleState({ library: { rifleId: 'user-rifle-1', cartridgeId: 'c1' } });
  saveUserLocation({ id: 'loc', name: 'L', photo: null, targets: [{ id: 't', name: 'A', rangeM: 300, losAngleRad: 0, coords: null, shape: { id: 'ussr-8' } }] });
  saveRangeSolverLocationState({ locationId: 'loc', targetId: 't' });
  saveRangeSolverTargetState({ rangeM: 300, losAngleRad: 0 });
  const { container, cleanup } = await mountSolver();
  const href = () => byClass(container, 'scope-view-target')[0]?.childNodes[0]?.getAttribute('href') || '';
  await waitFor(() => href().endsWith('/ussr-8-result.svg'), 'the target\'s own shape');
  const range = findAll(container, (n) => n.id === 'targetRange')[0];
  range.value = '350';
  fireEvent(range, 'input');
  await waitFor(() => href().endsWith('/ch-campagne-g-result.svg'), 'the default once the range is edited by hand');
  cleanup();
  deleteUserLocation('loc');
});

// ---- Hit probability and zoom to ellipses ----

const hpResult = { firstShot: 0.584, correctedShot: 0.913, own: { sdX: 0.02, sdY: 0.03 }, condition: { sdX: 0.15, sdY: 0.01 } };
const variableScope = (id) => fixedScope({ id, type: 'ffp', magnificationMin: 2, fovMinRad: 0.06 });
const ELLIPSE_95 = 2.4477;
const parseEllipseView = (transform) => {
  const m = /^translate\(500 500\) scale\(([-\d.e+]+)\) translate\(([-\d.]+) ([-\d.]+)\)$/.exec(transform || '');
  return m ? { m: Number(m[1]), cx: -Number(m[2]), cy: -Number(m[3]) } : null;
};

test('hit probability: first/corrected % over the reticle\'s top-right quadrant, mirroring the magnification; only with the target and a result', async () => {
  prefs.setScopeTargetOn(true);
  const view = scopeView({ target: true, ringPosition: 'hidden' });
  view.setOptic({ scope: variableScope('ffp-hp'), reticle: smallReticle });
  view.setTarget(plate);
  view.setShot({ elevationRad: 0.002, windageRad: 0.001, rangeM: 100 });
  await settle();
  const text = byClass(view.node, 'scope-view-hit-probability')[0];
  const zoomLabel = byClass(view.node, 'scope-view-zoom-label').find((n) => n !== text);
  const ellipsesButton = byClass(view.node, 'scope-view-ellipses-toggle')[0];
  const targetButton = byClass(view.node, 'scope-view-target-toggle')[0];
  assert.equal(view.wantsHitProbability(), true);
  assert.equal(text.style.display, 'none', 'no result yet');
  assert.equal(ellipsesButton.style.display, 'none');

  view.setHitProbability(hpResult);
  await settle();
  assert.equal(text.style.display, '');
  assert.equal(text.textContent, '58/91 %');
  near(Number(text.getAttribute('x')) + Number(zoomLabel.getAttribute('x')), 1000, 'mirrored across the vertical axis');
  assert.equal(text.getAttribute('y'), zoomLabel.getAttribute('y'));
  const canvas = byClass(view.node, 'scope-view-canvas')[0];
  assert.ok(canvas.getAttribute('aria-label').includes(t('rangeSolver.scopeView.hitProbabilityLabel', { first: '58', corrected: '91' })));
  assert.equal(ellipsesButton.style.display, '');
  const corner = ellipsesButton.parentNode;
  assert.equal(corner.className, 'scope-view-corner');
  assert.ok(corner.childNodes.indexOf(ellipsesButton) < corner.childNodes.indexOf(targetButton), 'beside the target\'s, inward');

  fireEvent(targetButton, 'click');
  await settle();
  assert.equal(view.wantsHitProbability(), false);
  assert.equal(text.style.display, 'none', 'not without the target');
  assert.equal(ellipsesButton.style.display, 'none');
  fireEvent(targetButton, 'click');
  await settle();
  assert.equal(text.style.display, '');
  view.setShot(null);
  await settle();
  assert.equal(text.style.display, 'none', 'not without a solution');

  const other = scopeView();
  other.setOptic({ scope: fixedScope(), reticle: smallReticle });
  other.setHitProbability(hpResult);
  other.setShot({ elevationRad: 0.002, windageRad: 0, rangeM: 100 });
  await settle();
  assert.equal(other.wantsHitProbability(), false);
  assert.equal(byClass(other.node, 'scope-view-hit-probability')[0].style.display, 'none');
  assert.equal(byClass(other.node, 'scope-view-ellipses-toggle').length, 0);
});

test('zoom to ellipses: both ellipses round the aiming point, the box with the target spanning 90 % of the square; the zoom frozen; remembered', async () => {
  const view = await withTarget(variableScope('ffp-ellipses'));
  view.setHitProbability(hpResult);
  await settle();
  const rect = targetRect(view);
  const unit = rect.width / plate.widthM;
  const field = byClass(view.node, 'scope-view-field')[0];
  const ring = byClass(view.node, 'zoom-ring')[0];
  const zoomValue = byClass(view.node, 'scope-view-zoom-value')[0];
  const before = field.getAttribute('transform');
  assert.equal(byClass(view.node, 'scope-view-ellipse').length, 0, 'no ellipses until switched on');
  assert.equal(byClass(view.node, 'scope-view-mark-ring').length, 1);

  fireEvent(byClass(view.node, 'scope-view-ellipses-toggle')[0], 'click');
  await settle();
  assert.equal(prefs.isScopeEllipsesOn(), true);
  const ellipses = byClass(view.node, 'scope-view-ellipse');
  assert.equal(ellipses.length, 2);
  const [conditions, own] = ellipses;
  for (const e of ellipses) {
    near(Number(e.getAttribute('cx')), rect.aimX, 'on the aiming point (x)');
    near(Number(e.getAttribute('cy')), rect.aimY, 'on the aiming point (y)');
  }
  near(Number(conditions.getAttribute('rx')), ELLIPSE_95 * hpResult.condition.sdX * unit, 'condition rx');
  near(Number(conditions.getAttribute('ry')), ELLIPSE_95 * hpResult.condition.sdY * unit, 'condition ry');
  near(Number(own.getAttribute('rx')), ELLIPSE_95 * hpResult.own.sdX * unit, 'own rx');
  near(Number(own.getAttribute('ry')), ELLIPSE_95 * hpResult.own.sdY * unit, 'own ry');

  const boxes = [[rect.x, rect.y, rect.x + rect.width, rect.y + rect.height], ...ellipses.map((e) => {
    const [cx, cy, rx, ry] = ['cx', 'cy', 'rx', 'ry'].map((k) => Number(e.getAttribute(k)));
    return [cx - rx, cy - ry, cx + rx, cy + ry];
  })];
  const x0 = Math.min(...boxes.map((b) => b[0])), x1 = Math.max(...boxes.map((b) => b[2]));
  const y0 = Math.min(...boxes.map((b) => b[1])), y1 = Math.max(...boxes.map((b) => b[3]));
  const framing = parseEllipseView(field.getAttribute('transform'));
  assert.ok(framing, field.getAttribute('transform'));
  assert.ok(Math.abs(framing.m * Math.max(x1 - x0, y1 - y0) / 900 - 1) < 1e-3, 'the larger side spans 90 % of the square');
  near(framing.cx, (x0 + x1) / 2, 'centred (x)');
  near(framing.cy, (y0 + y1) / 2, 'centred (y)');

  const glass = byClass(view.node, 'reticle-glass')[0];
  const rim = byClass(view.node, 'reticle-rim')[0];
  assert.equal(rim.style.display, 'none', 'no rim');
  const reach = Number(glass.getAttribute('r')) * framing.m;
  for (const [x, y] of [[0, 0], [1000, 0], [0, 1000], [1000, 1000]]) {
    const local = Math.hypot(framing.cx + (x - 500) / framing.m - 500, framing.cy + (y - 500) / framing.m - 500) * framing.m;
    assert.ok(local <= reach, 'glass over the whole square, not bounded by the field of view');
  }
  assert.ok(ring.className.includes('disabled'), 'the ring is frozen');
  const zoom = view.getZoom();
  fireEvent(ring, 'keydown', { key: 'ArrowUp' });
  await settle();
  assert.equal(view.getZoom(), zoom);
  assert.equal(zoomValue.style.visibility, 'hidden', 'no magnification readout');
  assert.equal(byClass(view.node, 'scope-view-mark-ring').length + byClass(view.node, 'scope-view-arrow-head').length, 0, 'no aiming mark');
  assert.equal(byClass(view.node, 'scope-view-holdover-toggle')[0].style.display, 'none');
  assert.equal(byClass(view.node, 'scope-view-bdc-toggle')[0].style.display, 'none');
  assert.equal(byClass(view.node, 'scope-view-wind-toggle')[0].style.display, '', 'the wind holds stay offered');
  assert.equal(byClass(view.node, 'scope-view-hit-probability')[0].style.display, '', 'the numbers stay');

  fireEvent(byClass(view.node, 'scope-view-ellipses-toggle')[0], 'click');
  await settle();
  assert.equal(prefs.isScopeEllipsesOn(), false);
  assert.equal(field.getAttribute('transform'), before);
  assert.equal(glass.getAttribute('r'), '490');
  assert.equal(rim.style.display, '');
  assert.equal(byClass(view.node, 'scope-view-ellipse').length, 0);
  assert.ok(!ring.className.includes('disabled'));
  assert.equal(zoomValue.style.visibility, '');
  assert.equal(byClass(view.node, 'scope-view-mark-ring').length, 1);

  // Remembered: a new view opens zoomed to ellipses once it has a result.
  prefs.setScopeEllipsesOn(true);
  const again = await withTarget(variableScope('ffp-ellipses'));
  assert.equal(parseEllipseView(byClass(again.node, 'scope-view-field')[0].getAttribute('transform')), null, 'not before a result');
  again.setHitProbability(hpResult);
  await settle();
  assert.ok(parseEllipseView(byClass(again.node, 'scope-view-field')[0].getAttribute('transform')));
});

test('zoom to ellipses: the wind holds move with the field, on the aiming point\'s level; zoom to reticle steps aside and comes back', async () => {
  const { integrate } = await import('../src/engine/trajectory.js');
  const { holdTable, withReferenceWind } = await import('../src/reticle/bdc-overlay.js');
  const state = { muzzleVelocity: 840, bc: 0.475, dragModel: 'G1', zeroRange: 100, sightHeightM: 0.05, maxRange: 1500, rangeStep: 5 };
  const still = holdTable(integrate({ ...state, windSpeed: 0, windAngleRad: 0 }).points);
  const reference = holdTable(integrate({ ...state, windSpeed: 4, windAngleRad: Math.PI / 2 }).points);
  const view = await withTarget(fixedScope({ id: 'fixed-ellipses' }), { elevationRad: 0.002, windageRad: 0, rangeM: 300 });
  view.setBdcTables({ still: withReferenceWind(still, reference, 4), referenceSpeed: 4 });
  view.setHitProbability(hpResult);
  const bottomRight = byClass(view.node, 'scope-view-corner-bottom-right')[0];
  const reticleZoomButton = byClass(view.node, 'scope-view-reticle-zoom-toggle')[0];
  fireEvent(reticleZoomButton, 'click');
  await settle();
  assert.equal(bottomRight.style.display, '');
  assert.equal(reticleZoomButton.getAttribute('aria-pressed'), 'true');
  const zoomedToReticle = byClass(view.node, 'scope-view-field')[0].getAttribute('transform');

  fireEvent(byClass(view.node, 'scope-view-ellipses-toggle')[0], 'click');
  await settle();
  assert.equal(bottomRight.style.display, 'none', 'zoom to reticle steps aside');
  const framing = parseEllipseView(byClass(view.node, 'scope-view-field')[0].getAttribute('transform'));
  assert.ok(framing);
  const aim = byClass(view.node, 'scope-view-ellipse')[0];
  const aimScreenX = 500 + framing.m * (Number(aim.getAttribute('cx')) - framing.cx);
  const aimScreenY = 500 + framing.m * (Number(aim.getAttribute('cy')) - framing.cy);
  const layer = byClass(view.node, 'scope-view-bdc')[0];
  const shift = /^translate\(([-\d.]+) ([-\d.]+)\)$/.exec(layer.getAttribute('transform'));
  assert.ok(shift, layer.getAttribute('transform'));
  const dots = byClass(view.node, 'scope-view-bdc-dot');
  const winds = byClass(view.node, 'scope-view-bdc-wind');
  assert.equal(dots.length, 1, 'the hold with no crosswind');
  assert.equal(winds.length, 12);
  // Drawn coordinates are rounded to 0.01 before the magnification.
  const close = (a, b, what) => assert.ok(Math.abs(a - b) < 0.02 * framing.m, `${what}: ${a} vs ${b} (×${framing.m})`);
  close(Number(dots[0].getAttribute('cx')) + Number(shift[1]), aimScreenX, 'no-crosswind hold on the aiming point (x)');
  for (const n of [...dots, ...winds]) close(Number(n.getAttribute('cy')) + Number(shift[2]), aimScreenY, 'on the aiming point\'s level');

  fireEvent(byClass(view.node, 'scope-view-wind-toggle')[0], 'click');
  await settle();
  assert.equal(byClass(view.node, 'scope-view-bdc-wind').length, 0, 'the wind toggle still works');

  fireEvent(byClass(view.node, 'scope-view-ellipses-toggle')[0], 'click');
  await settle();
  assert.equal(bottomRight.style.display, '');
  assert.equal(reticleZoomButton.getAttribute('aria-pressed'), 'true', 'zoom to reticle as it was');
  assert.equal(byClass(view.node, 'scope-view-field')[0].getAttribute('transform'), zoomedToReticle);
  assert.equal(layer.getAttribute('transform'), '');
});

test('the Range Solver shows the hit probability with the target, only for a cartridge with its muzzle-velocity SD and precision', async () => {
  const { saveRangeSolverTargetState } = await import('../src/range-solver-state.js');
  prefs.setScopeTargetOn(true);
  prefs.setScopeViewOn(true);
  const load = { id: 'c1', name: 'Load', muzzleVelocity: 850, referenceTempC: 15, velocityTempSensitivity: 0, bulletId: 'nato-m855' };
  userRifle({ scopeId: 'sb-pm2-3-20x50', reticleId: 'sb-p4fl', cartridges: [{ ...load, muzzleVelocitySD: 5, precision: { mode: 'own', r50Rad: mradToRad(0.1) } }] });
  saveRifleState({ library: { rifleId: 'user-rifle-1', cartridgeId: 'c1' } });
  saveRangeSolverTargetState({ rangeM: 300, losAngleRad: 0 });
  let { container, cleanup } = await mountSolver();
  const text = () => byClass(container, 'scope-view-hit-probability')[0];
  await waitFor(() => text() && text().style.display === '' && /^\d+\/\d+ %$/.test(text().textContent), 'the hit probability');
  assert.equal(byClass(container, 'scope-view-ellipses-toggle')[0].style.display, '');
  cleanup();

  userRifle({ scopeId: 'sb-pm2-3-20x50', reticleId: 'sb-p4fl', cartridges: [load] });
  ({ container, cleanup } = await mountSolver());
  await waitFor(() => byClass(container, 'scope-view-mark-ring').length === 1, 'the solved shot');
  await settle(150);
  assert.equal(text().style.display, 'none', 'nothing without the cartridge\'s values');
  assert.equal(byClass(container, 'scope-view-ellipses-toggle')[0].style.display, 'none');
  cleanup();
});

test('the Fire! pane\'s hit probability element: same numbers as the scope view, computed without it too, only with the cartridge\'s data', async () => {
  const { saveRangeSolverTargetState } = await import('../src/range-solver-state.js');
  prefs.setScopeTargetOn(true);
  prefs.setScopeViewOn(true);
  setFireConfig({ hitProbability: true });
  const load = { id: 'c1', name: 'Load', muzzleVelocity: 850, referenceTempC: 15, velocityTempSensitivity: 0, bulletId: 'nato-m855' };
  const withData = { ...load, muzzleVelocitySD: 5, precision: { mode: 'own', r50Rad: mradToRad(0.1) } };
  userRifle({ scopeId: 'sb-pm2-3-20x50', reticleId: 'sb-p4fl', cartridges: [withData] });
  saveRifleState({ library: { rifleId: 'user-rifle-1', cartridgeId: 'c1' } });
  saveRangeSolverTargetState({ rangeM: 400, losAngleRad: 0 });
  try {
    let { container, cleanup } = await mountSolver();
    const values = () => byClass(container, 'fire-hp-value').map((n) => n.textContent);
    const scopeText = () => byClass(container, 'scope-view-hit-probability')[0]?.textContent || '';
    await waitFor(() => /^\d+ %$/.test(values()[0] || '') && /\//.test(scopeText()), 'both hit probabilities');
    const [first, corrected] = values().map((v) => v.replace(' %', ''));
    assert.equal(scopeText(), `${first}/${corrected} %`, 'one result for both');
    assert.ok(byClass(container, 'fire-hp-ellipse').length === 2);
    assert.equal(byClass(container, 'fire-hp-grid-key')[0].textContent, 'mrad', 'the rifle\'s click unit');
    cleanup();

    setFireConfig({ scope: false });
    ({ container, cleanup } = await mountSolver());
    await waitFor(() => /^\d+ %$/.test(values()[0] || ''), 'the element without the scope view');
    assert.deepEqual(values(), [`${first} %`, `${corrected} %`]);
    cleanup();

    userRifle({ scopeId: 'sb-pm2-3-20x50', reticleId: 'sb-p4fl', cartridges: [load] });
    ({ container, cleanup } = await mountSolver());
    await settle(150);
    const pane = byClass(container, 'fire-pane')[0];
    assert.equal(byClass(pane, 'fire-cell-hit-probability').length, 0, 'not laid out without the cartridge\'s data');
    cleanup();
  } finally {
    setFireConfig({ hitProbability: false });
  }
});
