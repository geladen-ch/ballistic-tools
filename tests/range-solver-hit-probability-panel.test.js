import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './helpers/fake-dom.js';

installFakeDom();

const { initI18n, t } = await import('../src/i18n.js');
await initI18n();
const { hitProbabilityPanel } = await import('../src/ui/range-solver/hit-probability-panel.js');
const { ELLIPSE_95_FACTOR } = await import('../src/engine/dispersion-sources.js');
const { ELLIPSE_COLOURS } = await import('../src/ui/range-solver/ellipse-framing.js');

function findAll(node, pred, out = []) {
  if (pred(node)) out.push(node);
  for (const child of node.childNodes || []) findAll(child, pred, out);
  return out;
}
const classes = (n) => (n.getAttribute?.('class') || (typeof n.className === 'string' ? n.className : '')).split(' ');
const byClass = (root, cls) => findAll(root, (n) => classes(n).includes(cls));
const num = (n, k) => Number(n.getAttribute(k));
const near = (a, b, what, tol = 0.02) => assert.ok(Math.abs(a - b) <= tol, `${what}: ${a} vs ${b}`);

const result = { firstShot: 0.584, correctedShot: 0.913, own: { sdX: 0.02, sdY: 0.03 }, condition: { sdX: 0.15, sdY: 0.01 } };
const plate = { widthM: 0.4, heightM: 0.6, aimXM: 0.2, aimYM: 0.1 };
// The box holding the plate and both ellipses: x ±(2.4477 × 0.15) m, y from
// the plate's top (0.1 m above the point of aim) to its foot (0.5 m below).
const halfWidth = ELLIPSE_95_FACTOR * 0.15;
const scale = 900 / Math.max(2 * halfWidth, 0.6);
const aimX = 500;
const aimY = 500 + (0 - 0.2) * scale;

test('without a result: "—" for both shots, under their labels, and an empty view', () => {
  const panel = hitProbabilityPanel();
  const values = byClass(panel.node, 'fire-hp-value').map((n) => n.textContent);
  assert.deepEqual(values, ['—', '—']);
  const labels = byClass(panel.node, 'fire-hp-label').map((n) => n.textContent);
  assert.deepEqual(labels, [t('rangeSolver.hitProbability.firstShot'), t('rangeSolver.hitProbability.correctedShot')]);
  panel.setTarget(plate);
  assert.equal(byClass(panel.node, 'fire-hp-ellipse').length + byClass(panel.node, 'fire-hp-grid-line').length, 0);
  assert.equal(byClass(panel.node, 'fire-hp-grid-key')[0].textContent, '');
});

test('the numbers, the target and both ellipses framed with 90 % of the view, centred on the box that holds them', () => {
  const panel = hitProbabilityPanel();
  panel.setTarget(plate);
  panel.setResult({ result, rangeM: 100, clickUnit: 'mrad' });
  assert.deepEqual(byClass(panel.node, 'fire-hp-value').map((n) => n.textContent), ['58 %', '91 %']);
  const [conditions, own] = byClass(panel.node, 'fire-hp-ellipse');
  assert.equal(conditions.getAttribute('stroke'), ELLIPSE_COLOURS.conditions);
  assert.equal(own.getAttribute('stroke'), ELLIPSE_COLOURS.own);
  for (const e of [conditions, own]) {
    near(num(e, 'cx'), aimX, 'on the point of aim (x)');
    near(num(e, 'cy'), aimY, 'on the point of aim (y)');
  }
  near(num(conditions, 'rx'), 450, 'the wider ellipse spans 90 %');
  near(num(own, 'ry'), ELLIPSE_95_FACTOR * 0.03 * scale, 'own ry');
  const rect = byClass(panel.node, 'fire-hp-target')[0].childNodes[0];
  near(num(rect, 'x'), aimX - 0.2 * scale, 'target x');
  near(num(rect, 'y'), aimY - 0.1 * scale, 'target y');
  near(num(rect, 'height'), 0.6 * scale, 'target height');
  near(num(rect, 'y') + num(rect, 'height') / 2, 500 + (0.2 - 0.2) * scale, 'box centred');

  panel.setTarget(null);
  assert.equal(byClass(panel.node, 'fire-hp-target')[0].childNodes.length, 0);
  near(num(byClass(panel.node, 'fire-hp-ellipse')[0], 'rx'), 450, 'the ellipses alone, framed');
  near(num(byClass(panel.node, 'fire-hp-ellipse')[0], 'cy'), 500, 'centred');

  panel.setTarget({ ...plate, href: 'targets/x-result.svg' });
  assert.equal(byClass(panel.node, 'fire-hp-target')[0].childNodes[0].tagName.toLowerCase(), 'image');
  panel.setResult(null);
  assert.deepEqual(byClass(panel.node, 'fire-hp-value').map((n) => n.textContent), ['—', '—']);
});

test('the grid: every half mrad from the point of aim, the whole ones thick and the lines through the point of aim among them', () => {
  const panel = hitProbabilityPanel();
  panel.setTarget(plate);
  panel.setResult({ result, rangeM: 100, clickUnit: 'mrad' });
  const lines = byClass(panel.node, 'fire-hp-grid-line');
  const vertical = lines.filter((l) => l.getAttribute('x1') === l.getAttribute('x2'));
  const horizontal = lines.filter((l) => l.getAttribute('y1') === l.getAttribute('y2'));
  const gap = 0.05 * scale; // 0.5 mrad at 100 m
  const xs = vertical.map((l) => num(l, 'x1')).sort((a, b) => a - b);
  for (let i = 1; i < xs.length; i += 1) near(xs[i] - xs[i - 1], gap, 'half-mrad spacing', 0.02);
  assert.equal(xs.length, 2 * Math.floor(500 / gap) + 1, 'across the whole view');
  for (const l of vertical) {
    const steps = Math.round((num(l, 'x1') - aimX) / gap);
    assert.ok(classes(l).includes(steps % 2 === 0 ? 'whole' : 'half'), `x ${l.getAttribute('x1')}`);
  }
  assert.ok(vertical.some((l) => Math.abs(num(l, 'x1') - aimX) < 0.01 && classes(l).includes('whole')), 'through the point of aim');
  assert.ok(horizontal.some((l) => Math.abs(num(l, 'y1') - aimY) < 0.01 && classes(l).includes('whole')), 'through the point of aim');
  assert.equal(byClass(panel.node, 'fire-hp-grid-key')[0].textContent, 'mrad');
});

test('the grid in MOA; too dense, the half lines go first, then all but the two through the point of aim', () => {
  const panel = hitProbabilityPanel();
  panel.setTarget(plate);
  // 0.5 MOA at 400 m: 58 mm, apart enough on the smallest view.
  panel.setResult({ result, rangeM: 400, clickUnit: 'arcmin' });
  assert.equal(byClass(panel.node, 'fire-hp-grid-key')[0].textContent, 'MOA');
  assert.ok(byClass(panel.node, 'half').length > 0);
  // 0.5 mrad at 50 m: 25 mm, under 5 px apart on a 112 px view; whole mrad not.
  panel.setResult({ result, rangeM: 50, clickUnit: 'mrad' });
  assert.equal(byClass(panel.node, 'half').length, 0, 'half lines left out');
  assert.ok(byClass(panel.node, 'whole').length > 2);
  assert.equal(byClass(panel.node, 'fire-hp-grid-key')[0].textContent, 'mrad');
  // 0.5 MOA at 100 m: 15 mm — whole MOA too dense as well.
  panel.setResult({ result, rangeM: 100, clickUnit: 'arcmin' });
  assert.equal(byClass(panel.node, 'fire-hp-grid-line').length, 2, 'only the lines through the point of aim');
  assert.equal(byClass(panel.node, 'fire-hp-grid-key')[0].textContent, '');
});
