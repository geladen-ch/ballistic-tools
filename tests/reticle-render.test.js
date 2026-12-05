import test from 'node:test';
import assert from 'node:assert/strict';
import { circlePath, primitivePath } from '../src/reticle/render.js';

// M<x> <y>a<r> <r> 0 1 0 <dx> 0a<r> <r> 0 1 0 <dx2> 0Z
const ARCS = /^M(\S+) (\S+)a(\S+) (\S+) 0 1 0 (\S+) 0a(\S+) (\S+) 0 1 0 (\S+) 0Z$/;

function arcs(path) {
  const m = ARCS.exec(path);
  assert.ok(m, path);
  const [startX, startY, r1, r1y, dx1, r2, r2y, dx2] = m.slice(1).map(Number);
  return { startX, startY, r1, r1y, dx1, r2, r2y, dx2 };
}

test('a circle\'s two arcs meet a diameter apart, so they share one centre at any radius', () => {
  // Among them the radii that came out as two overlapping circles — a
  // vertical slot once magnified — when the radius and the diameter were
  // rounded separately (0.08 mrad dots on the 3-12× and 4-16× scopes).
  const radii = [0.3271, 0.4358, 0.5447, 0.2044, 0.3404, 0.005, 0.015, 1.005, 12.345];
  for (let i = 0; i < 2000; i += 1) radii.push(0.001 + i * 0.00137);
  for (const r of radii) {
    const a = arcs(circlePath(500.123, 250.456, r));
    assert.equal(a.r1, a.r1y, `${r}: round`);
    assert.equal(a.r2, a.r1, `${r}: one radius`);
    assert.ok(Math.abs(a.dx1 - 2 * a.r1) < 1e-9, `${r}: first arc spans the diameter (${a.dx1} vs 2 × ${a.r1})`);
    assert.equal(a.dx2, -a.dx1, `${r}: the second comes back`);
    assert.ok(Math.abs(a.r1 - r) <= 0.005 + 1e-9, `${r}: radius as rounded`);
    assert.ok(Math.abs(a.startX + a.r1 - 500.123) <= 0.01 + 1e-9, `${r}: centred`);
  }
});

test('disks and rings draw through it: every circle closes on its own centre', () => {
  const toScreen = (x, y) => [500 + x * 8176, 500 + y * 8176];
  const disk = primitivePath({ kind: 'disk', cx: 0.001, cy: -0.002, r: 4e-5 }, toScreen, 8176);
  const a = arcs(disk);
  assert.ok(Math.abs(a.dx1 - 2 * a.r1) < 1e-9, disk);
  const ring = primitivePath({ kind: 'ring', cx: 0, cy: 0, rOuter: 4e-5, rInner: 2.5e-5 }, toScreen, 8176);
  const [outer, inner] = ring.split('ZM').map((p, i) => (i === 0 ? `${p}Z` : `M${p}`));
  for (const path of [outer, inner]) {
    const c = arcs(path);
    assert.ok(Math.abs(c.dx1 - 2 * c.r1) < 1e-9, path);
  }
});
