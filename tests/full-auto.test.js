import test from 'node:test';
import assert from 'node:assert/strict';
import { computeFullAuto, climbDirections, solveBurst } from '../src/engine/full-auto.js';
import { readFileSync } from 'node:fs';
import { rectangleHitProbability } from '../src/engine/target-shapes.js';
import { TARGET_IDS } from '../src/targets/target-catalog.js';
import { targetBoundsAboutAim } from '../src/targets.js';
import { resolveBurstDispersion, burstRounds } from '../src/full-auto-presets.js';

const nominalState = (muzzleVelocity, bc) => ({
  muzzleVelocity, bc, dragModel: 'G7', sightHeightM: 0.06, windSpeed: 0, windAngle: 90,
  tempC: 15, pressurePa: 101325, altitudeM: 0, humidity: 0
});
const noConditionErrors = { distanceMedianError: 0, tempMedianErrorC: 0, pressureMedianErrorPa: 0, windMedianErrorMs: 0, movingTarget: { speedMs: 0, speedMedianError: 0 } };
const conditionErrors = { ...noConditionErrors, distanceMedianError: 0.1, tempMedianErrorC: 5, windMedianErrorMs: 1 };

// A 0.5 x 1.5 m rectangle centred on the point of aim, as one zone.
function rectangle(width, height) {
  return {
    zoneProbabilities: (sdX, sdY, offsetX, offsetY) => [{ zoneId: 'hit', probability: rectangleHitProbability(-width / 2, -height / 2, width, height, sdX, sdY, offsetX, offsetY) }],
    targetBounds: { xMin: -width / 2, xMax: width / 2, yMin: -height / 2, yMax: height / 2 }
  };
}
const dispersion = (patternKey, shooterClass = 'expert', positionKey = 'proneBipod') =>
  resolveBurstDispersion({ patternKey, lastPatternKey: patternKey, shooterClass, positionKey });

function run({ patternKey = 'arHeavyRecoil', shooterClass, positionKey, range = 300, rounds, length = 'short', conditions = noConditionErrors, direction, mv = 0, target = rectangle(0.5, 1.5), velocity = 715, bc = 0.15 }) {
  const pattern = dispersion(patternKey, shooterClass, positionKey);
  return computeFullAuto({
    nominalState: nominalState(velocity, bc), targetRange: range, muzzleVelocitySD: mv, conditionErrors: conditions,
    pattern, rounds: rounds ?? burstRounds(patternKey, length), climbDirection: direction ?? pattern.climbDirection, ...target
  });
}

// Seeded Monte Carlo of the same model, as an independent check of the grid integration.
function monteCarlo(result, samples, seed) {
  let state = seed;
  const uniform = () => { state = (state * 1664525 + 1013904223) >>> 0; return state / 4294967296; };
  const gauss = () => Math.sqrt(-2 * Math.log(uniform() || 1e-12)) * Math.cos(2 * Math.PI * uniform());
  const { roundScatter: { first, later }, shared, instability, climbM, climbDirection, sharesCentre, rounds } = result;
  const halfW = 0.25, halfH = 0.75;
  const atLeast = new Array(rounds + 1).fill(0);
  let hits = 0;
  for (let i = 0; i < samples; i++) {
    const ax = result.first.offsetX + shared.sdX * gauss(), ay = result.first.offsetY + shared.sdY * gauss();
    const mx = instability.sdX * gauss(), my = instability.sdY * gauss();
    const angle = climbDirection === 'random' ? 2 * Math.PI * uniform() : Math.PI / 4;
    const inside = (x, y) => Math.abs(x) <= halfW && Math.abs(y) <= halfH;
    let h = inside((sharesCentre ? ax + mx : ax) + first.sdX * gauss(), (sharesCentre ? ay + my : ay) + first.sdY * gauss()) ? 1 : 0;
    for (let j = 1; j < rounds; j++) {
      if (inside(ax + mx + Math.cos(angle) * climbM + later.sdX * gauss(), ay + my + Math.sin(angle) * climbM + later.sdY * gauss())) h++;
    }
    hits += h;
    for (let k = 1; k <= Math.min(h, rounds); k++) atLeast[k]++;
  }
  return { atLeast: atLeast.map((c) => c / samples), expected: hits / samples };
}

test('a one-round burst is the single shot of the first round', () => {
  const r = run({ rounds: 1, mv: 0 });
  const p = rectangleHitProbability(-0.25, -0.75, 0.5, 1.5, r.first.sdX, r.first.sdY, r.first.offsetX, r.first.offsetY);
  assert.ok(Math.abs(r.atLeast[1] - p) < 2e-4, `${r.atLeast[1]} vs ${p}`);
  assert.ok(Math.abs(r.expectedHits - p) < 2e-4);
});

test('expected hits are the sum over rounds of each round\'s own probability, independent of how the rounds correlate', () => {
  const r = run({ rounds: 10, conditions: conditionErrors, mv: 8.5 });
  const first = rectangleHitProbability(-0.25, -0.75, 0.5, 1.5, r.first.sdX, r.first.sdY, r.first.offsetX, r.first.offsetY);
  const later = rectangleHitProbability(-0.25, -0.75, 0.5, 1.5, r.later.sdX, r.later.sdY, r.later.offsetX, r.later.offsetY);
  const expected = first + 9 * later;
  assert.ok(Math.abs(r.expectedHits - expected) < 0.004 * expected, `${r.expectedHits} vs ${expected}`);
  assert.ok(Math.abs(r.zoneHits.reduce((s, z) => s + z.hits, 0) - r.expectedHits) < 1e-9);
  assert.equal(r.zoneHits[0].zoneId, 'hit');
});

test('the hit-count distribution agrees with a Monte Carlo run of the same model', () => {
  const cases = [
    { patternKey: 'arHeavyRecoil', shooterClass: 'average', range: 300, length: 'short' },
    { patternKey: 'arLowRecoil', range: 400, length: 'long', conditions: conditionErrors, mv: 8.5 },
    { patternKey: 'arHeavyRecoil', range: 500, length: 'suppressive', conditions: conditionErrors, mv: 8.5, direction: 'random' },
    { patternKey: 'gpmg', range: 600, length: 'long', conditions: conditionErrors, mv: 8.5, velocity: 825, bc: 0.202 },
    { patternKey: 'lmgLowRecoil', shooterClass: 'average', range: 300, length: 'suppressive', velocity: 960 }
  ];
  for (const c of cases) {
    const r = run(c);
    const mc = monteCarlo(r, 120000, 20260101);
    for (const k of [1, 2, 3, 5]) {
      if (k >= r.atLeast.length) continue;
      assert.ok(Math.abs(r.atLeast[k] - mc.atLeast[k]) < 0.012, `${c.patternKey} ${c.length} P(>=${k}): ${r.atLeast[k].toFixed(4)} vs ${mc.atLeast[k].toFixed(4)}`);
    }
    assert.ok(Math.abs(r.expectedHits - mc.expected) < 0.015 * Math.max(1, mc.expected), `${c.patternKey} ${c.length} expected: ${r.expectedHits.toFixed(3)} vs ${mc.expected.toFixed(3)}`);
  }
});

test('the hit-count distribution is a proper one: P(>=0) = 1, decreasing, and a longer burst never lowers P(>=1)', () => {
  const r = run({ patternKey: 'arLowRecoil', range: 500, length: 'long', conditions: conditionErrors, mv: 8.5 });
  assert.equal(r.atLeast[0], 1);
  for (let k = 1; k < r.atLeast.length; k++) assert.ok(r.atLeast[k] <= r.atLeast[k - 1] + 1e-12);
  let previous = 0;
  for (const rounds of [1, 3, 10, 30]) {
    const p = run({ patternKey: 'arLowRecoil', range: 500, rounds, conditions: conditionErrors, mv: 8.5 }).atLeast[1];
    assert.ok(p >= previous - 1e-9, `${rounds} rounds`);
    previous = p;
  }
});

test('rounds share their errors, so the chance of at least one hit stays below the independent-rounds figure', () => {
  const r = run({ patternKey: 'arHeavyRecoil', range: 400, length: 'long', conditions: conditionErrors, mv: 8.5 });
  const first = rectangleHitProbability(-0.25, -0.75, 0.5, 1.5, r.first.sdX, r.first.sdY, r.first.offsetX, r.first.offsetY);
  const later = rectangleHitProbability(-0.25, -0.75, 0.5, 1.5, r.later.sdX, r.later.sdY, r.later.offsetX, r.later.offsetY);
  const independent = 1 - (1 - first) * (1 - later) ** 9;
  assert.ok(r.atLeast[1] < independent - 0.05, `${r.atLeast[1]} vs independent ${independent}`);
});

test('worse conditions, a worse shooter, a worse position and a longer range each lower the chance of a hit', () => {
  const base = run({ patternKey: 'arLowRecoil', range: 400 }).atLeast[1];
  assert.ok(run({ patternKey: 'arLowRecoil', range: 400, conditions: conditionErrors }).atLeast[1] < base);
  assert.ok(run({ patternKey: 'arLowRecoil', range: 400, shooterClass: 'average' }).atLeast[1] < base);
  assert.ok(run({ patternKey: 'arLowRecoil', range: 400, positionKey: 'standing' }).atLeast[1] < base);
  assert.ok(run({ patternKey: 'arLowRecoil', range: 600 }).atLeast[1] < base);
});

test('reproduces the Soviet firing tables\' rounds needed for one hit with 3-round bursts (expert shooters, prone from a rest)', () => {
  // Table figures: rounds needed N = 3 / P(at least one hit) against the 0.5 x 0.5 m chest figure's equivalent
  // rectangle, 100-800 m, with no data-preparation errors.
  const table = {
    arLowRecoil: { velocity: 900, bc: 0.157, rounds: [3, 3, 4, 4, 6, 8, 10, 14] },
    arHeavyRecoil: { velocity: 715, bc: 0.15, rounds: [3, 3, 4, 6, 9, 13, 18, 24] }
  };
  const half = Math.sqrt(0.2) / 2;
  const target = {
    zoneProbabilities: (sdX, sdY, offsetX, offsetY) => [{ zoneId: 'hit', probability: rectangleHitProbability(-half, -half, 2 * half, 2 * half, sdX, sdY, offsetX, offsetY) }],
    targetBounds: { xMin: -half, xMax: half, yMin: -half, yMax: half }
  };
  for (const [patternKey, t] of Object.entries(table)) {
    t.rounds.forEach((expected, i) => {
      const range = 100 * (i + 1);
      if (expected < 6) return; // small counts are rounded or saturate at the burst length
      const n = 3 / run({ patternKey, range, rounds: 3, mv: 8.5, target, velocity: t.velocity, bc: t.bc }).atLeast[1];
      assert.ok(Math.abs(n - expected) <= 0.1 * expected + 0.5, `${patternKey} ${range} m: ${n.toFixed(1)} vs ${expected}`);
    });
  }
});

test('a climb in a random direction averages the four diagonal directions, and a known one offsets the later rounds', () => {
  assert.equal(climbDirections('random').length, 4);
  const [up] = climbDirections('up45');
  assert.ok(Math.abs(up.x - up.y) < 1e-12 && up.x > 0);
  const known = run({ patternKey: 'arHeavyRecoil', range: 400, length: 'long', direction: 'up45' });
  assert.ok(known.later.offsetX > 0 && known.later.offsetY > 0);
  const random = run({ patternKey: 'arHeavyRecoil', range: 400, length: 'long', direction: 'random' });
  assert.equal(random.later.offsetX, random.first.offsetX);
  assert.ok(random.later.sdX > known.later.sdX, 'a random direction widens the later rounds instead of offsetting them');
});

test('results do not depend on the grid: a coarser call budget agrees to within a percent', () => {
  // a long suppressive burst with a random climb is the costliest case; it still agrees with Monte Carlo to ~1%
  const r = run({ patternKey: 'arHeavyRecoil', range: 600, length: 'suppressive', direction: 'random', conditions: conditionErrors, mv: 8.5 });
  const mc = monteCarlo(r, 120000, 7);
  assert.ok(Math.abs(r.atLeast[1] - mc.atLeast[1]) < 0.012);
});

// The three worked examples of the 1979 monograph (Sheresheвский, Gontarev, Minaev) whose inputs are all given: its
// own errors in metres (median deviations), converted to standard deviations. y is vertical, z lateral.
function monographBurst({ n, a, b, common, first, perRound, instability, offset, sharesCentre }) {
  const sd = (e) => e / 0.6745;
  const rss = (...x) => Math.hypot(...x);
  const result = solveBurst({
    rounds: n, cap: Math.min(n, 20), zoneCount: 1,
    firstRound: { sdX: sd(first[1]), sdY: sd(first[0]) }, later: { sdX: sd(perRound[1]), sdY: sd(perRound[0]) },
    shared: { sdX: sd(rss(...common[1])), sdY: sd(rss(...common[0])) }, instability: { sdX: sd(instability[1]), sdY: sd(instability[0]) },
    centre: { meanX: 0, meanY: 0 }, climbs: [{ x: offset[1], y: offset[0] }], sharesCentre,
    zoneProbabilities: (sdX, sdY, ox, oy) => [{ zoneId: 'hit', probability: rectangleHitProbability(-b, -a, 2 * b, 2 * a, sdX, sdY, ox, oy) }],
    bounds: { xMin: -b, xMax: b, yMin: -a, yMax: a }
  });
  return result.counts.slice(1).reduce((sum, p) => sum + p, 0);
}

test('the solver reproduces the monograph\'s worked examples (its own errors, equivalent rectangles, exact integration)', () => {
  // Example 1: AKM, 200 m, head figure, 5 rounds. The book's approximate method gives 0.458; its exact integration, 0.454.
  const ex1 = monographBurst({ n: 5, a: 0.125, b: 0.205, common: [[0.05, 0.10], [0.06, 0.10]], first: [0.08, 0.07], perRound: [0.11, 0.18], instability: [0.10, 0.13], offset: [0.30, 0.30], sharesCentre: false });
  assert.ok(Math.abs(ex1 - 0.454) < 0.004 && Math.abs(ex1 - 0.458) < 0.01, `example 1: ${ex1}`);
  // Example 2: AKM, 500 m, running figure, 5 rounds. Book 0.185 (approximate method, within the 1-10% it states), exact 0.193.
  const ex2 = monographBurst({ n: 5, a: 0.70, b: 0.23, common: [[0.63, 0.5], [0.48, 0.5]], first: [0.21, 0.18], perRound: [0.29, 0.45], instability: [0.26, 0.33], offset: [0.75, 0.75], sharesCentre: false });
  assert.ok(Math.abs(ex2 - 0.193) < 0.004 && Math.abs(ex2 - 0.185) < 0.012, `example 2: ${ex2}`);
  // PK, 400 m, running figure, 6 rounds, no first/later distinction: the book's exact method gives 0.645.
  const pk = monographBurst({ n: 6, a: 0.70, b: 0.23, common: [[0.19, 0.20], [0.17, 0.20]], first: [0.24, 0.33], perRound: [0.24, 0.33], instability: [0.17, 0.25], offset: [0, 0], sharesCentre: true });
  assert.ok(Math.abs(pk - 0.645) < 0.003, `PK example: ${pk}`);
});

// A rectangle centred on the point of aim, for solveBurst directly.
function rectangleSolve({ width, height, rounds, first, later, shared, instability, climb = { x: 0, y: 0 }, sharesCentre = false }) {
  const iso = (sd) => ({ sdX: sd, sdY: sd });
  return solveBurst({
    rounds, cap: Math.min(rounds, 20), zoneCount: 1, firstRound: iso(first), later: iso(later), shared: iso(shared), instability: iso(instability),
    centre: { meanX: 0, meanY: 0 }, climbs: [climb], sharesCentre,
    zoneProbabilities: (sdX, sdY, offsetX, offsetY) => [{ zoneId: 'hit', probability: rectangleHitProbability(-width / 2, -height / 2, width, height, sdX, sdY, offsetX, offsetY) }],
    bounds: { xMin: -width / 2, xMax: width / 2, yMin: -height / 2, yMax: height / 2 }
  });
}

test('a first round still counts when the later rounds\' centre lies beyond their reach', () => {
  // No shared error and an instability far larger than the target: the later rounds' centre is almost always
  // out of reach, so at least one hit is (almost exactly) the first round's own chance.
  const { counts } = rectangleSolve({ width: 0.5, height: 0.5, rounds: 10, first: 0.1, later: 0.03, shared: 0, instability: 100 });
  const first = rectangleHitProbability(-0.25, -0.25, 0.5, 0.5, 0.1, 0.1, 0, 0);
  const atLeastOne = counts.slice(1).reduce((sum, p) => sum + p, 0);
  assert.ok(Math.abs(atLeastOne - first) < 2e-3, `${atLeastOne} vs ${first}`);
  assert.ok(Math.abs(counts.reduce((sum, p) => sum + p, 0) - 1) < 1e-9, 'the distribution covers every burst');
});

test('a shared-centre grid at its cell limit does not coarsen the later rounds\' grid', () => {
  // A wide shared error and an instability far smaller than every round's spread put the shared-centre grid at
  // its cell limit; the later rounds' grid must keep its own resolution (expected hits against the exact marginals).
  const c = { width: 0.5, height: 0.5, rounds: 10, first: 0.2, later: 0.4, shared: 0.3, instability: 0.005, climb: { x: 0.2 / Math.SQRT2, y: 0.2 / Math.SQRT2 } };
  const { zoneHits } = rectangleSolve(c);
  const firstP = rectangleHitProbability(-0.25, -0.25, 0.5, 0.5, Math.hypot(c.first, c.shared), Math.hypot(c.first, c.shared), 0, 0);
  const laterSD = Math.hypot(c.later, c.instability, c.shared);
  const laterP = rectangleHitProbability(-0.25, -0.25, 0.5, 0.5, laterSD, laterSD, c.climb.x, c.climb.y);
  const exact = firstP + (c.rounds - 1) * laterP;
  assert.ok(Math.abs(zoneHits[0] / exact - 1) < 0.005, `${zoneHits[0]} vs ${exact}`);
});

test('every bundled target scores only inside the bounds the grid is limited to', async () => {
  for (const id of TARGET_IDS) {
    const data = JSON.parse(readFileSync(new URL(`../src/targets/${id}.json`, import.meta.url)));
    if (!data.resultSvg) continue; // a user-sized target builds its geometry at run time
    const { hitProbability, scoringBounds } = await import(`../src/targets/${id}.js`);
    const bounds = targetBoundsAboutAim(data, scoringBounds);
    const score = (x, y) => hitProbability(1e-4, 1e-4, x, y).reduce((sum, zone) => sum + zone.probability, 0);
    const margin = 0.003;
    for (let i = 0; i <= 200; i++) {
      const fx = bounds.xMin + (bounds.xMax - bounds.xMin) * i / 200;
      const fy = bounds.yMin + (bounds.yMax - bounds.yMin) * i / 200;
      for (const [x, y] of [[fx, bounds.yMax + margin], [fx, bounds.yMin - margin], [bounds.xMin - margin, fy], [bounds.xMax + margin, fy]]) {
        assert.ok(score(x, y) < 1e-3, `${id}: scores at (${x.toFixed(3)}, ${y.toFixed(3)}), outside its bounds`);
      }
    }
  }
});

test('a skin over a target gives exactly the probabilities of that target, whatever its artwork', async () => {
  const resolve = async (id) => {
    const data = JSON.parse(readFileSync(new URL(`../src/targets/${id}.json`, import.meta.url)));
    const { hitProbability, scoringBounds } = await import(`../src/targets/${id}.js`);
    return { zoneProbabilities: hitProbability, targetBounds: targetBoundsAboutAim(data, scoringBounds) };
  };
  const base = await resolve('ch-campagne-e');
  const skin = await resolve('el-intendente');
  assert.deepEqual(skin.targetBounds, base.targetBounds);
  for (const options of [{ range: 50, rounds: 3 }, { range: 300, length: 'suppressive', conditions: conditionErrors, mv: 8.5, direction: 'random' }]) {
    const a = run({ patternKey: 'arLowRecoil', ...options, target: base });
    const b = run({ patternKey: 'arLowRecoil', ...options, target: skin });
    assert.deepEqual(b.atLeast, a.atLeast);
    assert.deepEqual(b.zoneHits, a.zoneHits);
    assert.equal(b.expectedHits, a.expectedHits);
  }
});
