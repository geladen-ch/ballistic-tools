import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { installFakeDom, fireEvent, makeElement } from './helpers/fake-dom.js';

installFakeDom();

const { initI18n } = await import('../src/i18n.js');
await initI18n();
const { setCookie, removeCookie } = await import('../src/cookies.js');
const { usableTargetShape, TARGET_SIZE_FIELDS } = await import('../src/target-shape.js');
const { getDefaultTargetShape, setDefaultTargetShape, targetShapeOf } = await import('../src/default-target-prefs.js');
const { targetShapePicker } = await import('../src/ui/target-shape-picker.js');
const { scopeTargetArtwork } = await import('../src/ui/range-solver/scope-target.js');
const { targetForm } = await import('../src/ui/locations/target-form.js');
const { encodeLocation, decodeLocation } = await import('../src/record-codec.js');
const { TARGET_IDS } = await import('../src/targets/target-catalog.js');
const { loadTarget } = await import('../src/targets.js');
const settingsView = await import('../src/views/settings-view.js');

const COOKIE = 'ballistics_default_target_shape_v1';
test.beforeEach(() => removeCookie(COOKIE));

function findAll(node, pred, out = []) {
  if (pred(node)) out.push(node);
  for (const child of node.childNodes || []) findAll(child, pred, out);
  return out;
}
const byId = (root, id) => findAll(root, (n) => n.id === id)[0];
const tiles = (root) => findAll(root, (n) => (n.className || '').split(' ').includes('target-picker-item'));
const activeTile = (root) => tiles(root).findIndex((n) => n.className.includes('active'));
async function tilesReady(root) {
  for (let i = 0; i < 500 && !tiles(root).length; i++) await new Promise((r) => setTimeout(r, 10));
  assert.ok(tiles(root).length, 'the picker filled');
}

test('a usable shape: a known target, with its own sizes and nothing else', () => {
  for (const id of TARGET_IDS.filter((t) => !TARGET_SIZE_FIELDS[t])) assert.deepEqual(usableTargetShape({ id, diameterM: 1 }), { id });
  assert.deepEqual(usableTargetShape({ id: 'circle-gong', diameterM: 0.3, widthM: 1 }), { id: 'circle-gong', diameterM: 0.3 });
  for (const bad of [null, undefined, 'circle-gong', {}, { id: 'gone' }, { id: 'circle-gong' }, { id: 'circle-gong', diameterM: 0 }, { id: 'rect-plate', widthM: 1, heightM: null }]) {
    assert.equal(usableTargetShape(bad), null, JSON.stringify(bad));
  }
});

test('the sized targets are exactly the ones whose data says so', async () => {
  for (const id of TARGET_IDS) assert.equal(!!(await loadTarget(id)).custom, !!TARGET_SIZE_FIELDS[id], id);
});

test('the default shape: Field G until set, remembered, never replaced by an unusable one', () => {
  assert.deepEqual(getDefaultTargetShape(), { id: 'ch-campagne-g' });
  setDefaultTargetShape({ id: 'circle-gong', diameterM: 0.3 });
  setDefaultTargetShape({ id: 'circle-gong', diameterM: NaN });
  assert.deepEqual(getDefaultTargetShape(), { id: 'circle-gong', diameterM: 0.3 });
  assert.deepEqual(targetShapeOf(null), { id: 'circle-gong', diameterM: 0.3 });
  assert.deepEqual(targetShapeOf({ shape: { id: 'from-the-future' } }), { id: 'circle-gong', diameterM: 0.3 });
  assert.deepEqual(targetShapeOf({ shape: { id: 'ussr-8' } }), { id: 'ussr-8' });
  setCookie(COOKIE, '{broken');
  assert.deepEqual(getDefaultTargetShape(), { id: 'ch-campagne-g' });
});

test('artwork extents match what the scope view scales by', async () => {
  for (const id of TARGET_IDS.filter((t) => !TARGET_SIZE_FIELDS[t])) {
    const art = await scopeTargetArtwork({ id });
    const { pxPerMeter } = (await loadTarget(id)).resultSvg;
    const svg = readFileSync(new URL(`../src/targets/${id}-result.svg`, import.meta.url), 'utf8');
    const [x, y, w, h] = /viewBox="([^"]*)"/.exec(svg)[1].split(/\s+/).map(Number);
    assert.deepEqual([x, y], [0, 0], id);
    assert.ok(Math.abs(w / pxPerMeter - art.widthM) < 1e-4, `${id} width`);
    assert.ok(Math.abs(h / pxPerMeter - art.heightM) < 1e-4, `${id} height`);
  }
});

test('the picker shows the size fields of the picked target only', async () => {
  const picker = targetShapePicker({ shape: { id: 'circle-gong', diameterM: 0.3 } });
  await picker.ready;
  const shown = (id) => {
    let n = byId(picker.node, id);
    for (; n; n = n.parentNode) if (n.style?.display === 'none') return false;
    return true;
  };
  assert.deepEqual(['circleGongDiameter', 'rectPlateWidth', 'rectPlateHeight'].map(shown), [true, false, false]);
  fireEvent(tiles(picker.node)[1], 'click');
  assert.deepEqual(['circleGongDiameter', 'rectPlateWidth', 'rectPlateHeight'].map(shown), [false, true, true]);
  assert.deepEqual(picker.getShape(), { id: 'rect-plate', widthM: 0.4, heightM: 0.5 });
});

test('Settings: a pick is saved, an invalid size is not', async () => {
  const container = makeElement('main');
  settingsView.mount(container, 'range-solver');
  await tilesReady(container);
  fireEvent(tiles(container)[0], 'click');
  assert.deepEqual(getDefaultTargetShape(), { id: 'circle-gong', diameterM: 0.25 });
  const input = byId(container, 'circleGongDiameter');
  input.value = '30';
  fireEvent(input, 'input');
  const saved = getDefaultTargetShape();
  assert.equal(saved.id, 'circle-gong');
  assert.ok(Math.abs(saved.diameterM - 0.3) < 1e-12 || Math.abs(saved.diameterM - 0.03) < 1e-12, 'stored in metres');
  input.value = '99999';
  fireEvent(input, 'input');
  assert.deepEqual(getDefaultTargetShape(), saved);
});

async function editTarget(initialValues, act = () => {}) {
  let saved = null;
  const form = targetForm({ initialValues: { name: 'A', rangeM: 300, ...initialValues }, onSave: (v) => { saved = v; } });
  await tilesReady(form.node);
  act(form.node);
  fireEvent(findAll(form.node, (n) => n.getAttribute?.('data-i18n') === 'rangeSolverLocations.saveTargetButton')[0], 'click');
  return { saved, node: form.node };
}

test('target form: default unless picked, cleared by the default tile, an unknown shape kept', async () => {
  const untouched = await editTarget({});
  assert.equal(activeTile(untouched.node), 0, 'the default tile');
  assert.ok(!('shape' in untouched.saved), 'no field on a target that never had a shape');

  const picked = await editTarget({}, (node) => fireEvent(tiles(node)[1], 'click'));
  assert.deepEqual(picked.saved.shape, { id: 'circle-gong', diameterM: 0.25 });

  const cleared = await editTarget({ shape: { id: 'ussr-8' } }, (node) => fireEvent(tiles(node)[0], 'click'));
  assert.equal(cleared.saved.shape, null);

  const future = { id: 'from-the-future', foo: 1 };
  const kept = await editTarget({ shape: future });
  assert.equal(activeTile(kept.node), 0);
  assert.deepEqual(kept.saved.shape, future);
});

test('target form: an invalid size blocks Save', async () => {
  const { saved } = await editTarget({ shape: { id: 'circle-gong', diameterM: 0.3 } }, (node) => {
    const input = byId(node, 'circleGongDiameter');
    input.value = '0';
    input.scrollIntoView = () => {};
    fireEvent(input, 'input');
  });
  assert.equal(saved, null);
});

test('a target\'s shape survives storage', () => {
  const shape = { id: 'rect-plate', widthM: 0.4, heightM: 0.5 };
  const location = { id: 'l', name: 'L', targets: [{ id: 't', rangeM: 300, losAngleRad: 0, shape }] };
  assert.deepEqual(decodeLocation(JSON.parse(JSON.stringify(encodeLocation(location)))).targets[0].shape, shape);
});
