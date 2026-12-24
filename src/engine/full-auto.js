// Orchestrates the "Full auto" scenario: one burst of n rounds at one target.
//
// Where a round lands is the sum of independent Gaussian errors per axis, and the errors differ in how many
// rounds share them:
//
//   * the condition errors (range, temperature, pressure and wind estimation, target lead) and the nominal
//     offset (drop at the battle zero, aiming offsets) are shared by every round of the burst: the shared
//     centre A;
//   * the burst's instability (how the weapon is held and shouldered this burst) is shared by the later
//     rounds, which together land around Z = A + M, offset from the first round by the climb d;
//   * every round has its own scatter: the first round's own spread (about A, or about Z for a weapon whose
//     tables make no first/later distinction), and the later rounds' per-round spread (about Z + d), each
//     with the muzzle-velocity spread through the trajectory added vertically.
//
// Given the shared values the rounds are independent, so the hit count of a burst is a Bernoulli round (the
// first) plus a binomial count (the later rounds). The probability distribution of the count follows by
// averaging that over the distribution of the shared values, which this module does deterministically on a grid
// of positions (no random sampling): cell by cell, each weighted by the exact Gaussian probability of its cell
// and limited to where the target can be hit. A grid is used instead of a few Gauss-Hermite points because the
// integrand is only smooth on the scale of one round's spread, which can be far smaller than the shared
// errors' (long range, large estimation errors), and a handful of points would then straddle the target.
import { solveZeroAngle, computeImpact } from './trajectory.js';
import {
  angularSDToLinear, trajectoryPerturbationSD, conditionContributions, combineSD
} from './dispersion-sources.js';
import { erf } from './target-shapes.js';
import { angleToLinearAtRange, degToRad } from '../quantity.js';

// How far (in standard deviations of the round's own spread) from the target a round can still hit it, and how
// far (in standard deviations of a shared error) the grid reaches.
const REACH_SIGMAS = 4.5;
const DISTRIBUTION_SIGMAS = 5;
// Cell size relative to the finest spread the cell must resolve, from the finest tried to the coarsest the
// budget of scoring-function calls may force, and the most cells an axis grid may use.
const CELL_SIZES = [0.25, 0.35, 0.5, 0.7, 1];
const CALL_BUDGET = 8000;
const MAX_CELLS_SHARED = 101;
const MAX_CELLS_CENTRE = 201;
// A distribution narrower than this (m) is a point; a round's own spread is never narrower than the smallest
// one a scoring function can take.
const POINT_SD = 1e-9;
const MIN_ROUND_SD = 1e-6;
// The count distribution is tracked up to this many hits; the last state means "this many or more".
export const HIT_COUNT_CAP = 20;
// Directions tried for a climb in a random direction, equally spaced around the circle.
const RANDOM_DIRECTION_COUNT = 4;
// Share of the weight a transition may drop below which its cell is skipped.
const NEGLIGIBLE_WEIGHT = 1e-12;

const SQRT_2 = Math.SQRT2;
const normalCdf = (z) => 0.5 * (1 + erf(z / SQRT_2));

// Climb directions: the later rounds' offset from the first round as unit vectors (x to the right, y up) with
// equal weights. "up45" is up and to the right at 45 degrees above the horizontal; "random" is any direction.
export function climbDirections(key) {
  if (key === 'random') {
    return Array.from({ length: RANDOM_DIRECTION_COUNT }, (_, i) => {
      const angle = degToRad((i + 0.5) * 360 / RANDOM_DIRECTION_COUNT);
      return { x: Math.cos(angle), y: Math.sin(angle) };
    });
  }
  const angle = degToRad(45);
  return [{ x: Math.cos(angle), y: Math.sin(angle) }];
}

// A grid over a Gaussian N(mean, sd) restricted to [lo, hi]: equal cells no wider than `step` (and at most
// `maxCells` of them) with the exact probability of each. A distribution narrower than a point is a point.
function gaussianGrid(mean, sd, lo, hi, step, maxCells) {
  if (!(sd > POINT_SD)) return { points: [mean], edges: [mean, mean], weights: [1], sd: 0 };
  const from = Math.max(lo, mean - DISTRIBUTION_SIGMAS * sd);
  const to = Math.min(hi, mean + DISTRIBUTION_SIGMAS * sd);
  if (!(to > from)) return { points: [], edges: [], weights: [], sd };
  const cells = Math.max(1, Math.min(maxCells, Math.ceil((to - from) / step)));
  const width = (to - from) / cells;
  const points = [], edges = [from], weights = [];
  let previous = normalCdf((from - mean) / sd);
  for (let i = 0; i < cells; i++) {
    const right = from + (i + 1) * width;
    const next = normalCdf((right - mean) / sd);
    points.push(from + (i + 0.5) * width);
    edges.push(right);
    weights.push(next - previous);
    previous = next;
  }
  return { points, edges, weights, sd };
}

// The probabilities that a point at `center` (a distribution N(center, sd)) lies in each cell of `grid`, for
// every point of `from`: the transition weights, with the range of cells that matter for each.
function transition(fromPoints, sd, grid) {
  const rows = [];
  const cells = grid.points.length;
  if (cells === 0) return fromPoints.map(() => ({ weights: new Float64Array(0), first: -1, last: -1 }));
  for (const center of fromPoints) {
    const weights = new Float64Array(cells);
    let first = -1, last = -1;
    let previous = normalCdf((grid.edges[0] - center) / sd);
    for (let j = 0; j < cells; j++) {
      const next = normalCdf((grid.edges[j + 1] - center) / sd);
      const w = next - previous;
      previous = next;
      weights[j] = w;
      if (w > NEGLIGIBLE_WEIGHT) {
        if (first < 0) first = j;
        last = j;
      }
    }
    rows.push({ weights, first, last });
  }
  return rows;
}

// The distribution of the number of hits in `trials` independent rounds that each hit with probability p, as
// the probabilities of 0 .. cap-1 hits and, last, of cap or more. Writes into `out` from `offset`.
function binomialCounts(p, trials, cap, out, offset) {
  for (let k = 0; k <= cap; k++) out[offset + k] = 0;
  out[offset] = 1;
  const q = 1 - p;
  for (let t = 0; t < trials; t++) {
    // the last state absorbs: "cap or more" stays "cap or more" and takes the state below it on a hit
    out[offset + cap] += out[offset + cap - 1] * p;
    for (let k = Math.min(t + 1, cap - 1); k >= 1; k--) out[offset + k] = out[offset + k] * q + out[offset + k - 1] * p;
    out[offset] *= q;
  }
}

function sumProbability(zones) {
  let total = 0;
  for (const zone of zones) total += zone.probability;
  return total;
}

// The solution of the burst (exported for the tests, which feed it the monograph's own errors), averaged over the climb directions: { counts, zoneHits } with `counts` the
// distribution of the hit count (cap + 1 states, see HIT_COUNT_CAP) accumulated from the probability mass the
// grids cover (the rest is misses), and `zoneHits` the expected number of hits per zone.
export function solveBurst({ rounds, cap, zoneCount, firstRound, later, shared, instability, centre, climbs, sharesCentre, zoneProbabilities, bounds }) {
  const laterTrials = rounds - 1;
  const states = cap + 1;
  const counts = new Float64Array(states);
  const zoneHits = new Float64Array(zoneCount);
  const directionWeight = 1 / climbs.length;

  // Windows (per axis) from which a round of the given spread can still hit the target. The later rounds' window
  // covers every climb direction, so the grids (and the first round's evaluations on them) are shared by all.
  const reach = (spread, lo, hi) => [lo - REACH_SIGMAS * spread, hi + REACH_SIGMAS * spread];
  const climbRange = (axis) => [Math.min(...climbs.map((c) => c[axis])), Math.max(...climbs.map((c) => c[axis]))];
  const [climbMinX, climbMaxX] = climbRange('x');
  const [climbMinY, climbMaxY] = climbRange('y');
  const [firstLoX, firstHiX] = reach(firstRound.sdX, bounds.xMin, bounds.xMax);
  const [firstLoY, firstHiY] = reach(firstRound.sdY, bounds.yMin, bounds.yMax);
  const [laterLoX, laterHiX] = reach(later.sdX, bounds.xMin - climbMaxX, bounds.xMax - climbMinX);
  const [laterLoY, laterHiY] = reach(later.sdY, bounds.yMin - climbMaxY, bounds.yMax - climbMinY);
  const centreSdX = Math.hypot(shared.sdX, instability.sdX);
  const centreSdY = Math.hypot(shared.sdY, instability.sdY);

  // The grid built with the finest cell size (a fraction of the spread it must resolve) whose scoring-function
  // calls stay within `budget` (a complex target's function is the costly part); the coarsest if none does.
  const finest = (build, calls, budget) => {
    let built = build(CELL_SIZES[0]);
    for (let i = 1; i < CELL_SIZES.length && calls(built) > budget; i++) built = build(CELL_SIZES[i]);
    return built;
  };
  const cellCount = (gx, gy) => gx.points.length * gy.points.length;

  let grids;
  if (sharesCentre) {
    // The first round shares the later rounds' centre Z (no first/later distinction in the weapon's tables).
    grids = finest((cell) => ({
      zx: gaussianGrid(centre.meanX, centreSdX, Math.min(firstLoX, laterLoX), Math.max(firstHiX, laterHiX), cell * Math.min(firstRound.sdX, later.sdX), MAX_CELLS_CENTRE),
      zy: gaussianGrid(centre.meanY, centreSdY, Math.min(firstLoY, laterLoY), Math.max(firstHiY, laterHiY), cell * Math.min(firstRound.sdY, later.sdY), MAX_CELLS_CENTRE)
    }), (g) => 2 * cellCount(g.zx, g.zy) * climbs.length, CALL_BUDGET);
  } else {
    // The first round depends on the shared centre A alone, the later rounds on Z = A + M (M the instability):
    // average over A, and for each A over the cells of Z. The two grids are sized separately, each against what
    // the other leaves of the budget (but never less than half of it): coarsening one grid cannot pay for the
    // other, and a grid already at its cell limit gains nothing from a coarser cell size.
    const buildShared = (cell) => ({
      ax: gaussianGrid(centre.meanX, shared.sdX, Math.min(firstLoX, laterLoX - REACH_SIGMAS * instability.sdX), Math.max(firstHiX, laterHiX + REACH_SIGMAS * instability.sdX), cell * Math.min(firstRound.sdX, instability.sdX), MAX_CELLS_SHARED),
      ay: gaussianGrid(centre.meanY, shared.sdY, Math.min(firstLoY, laterLoY - REACH_SIGMAS * instability.sdY), Math.max(firstHiY, laterHiY + REACH_SIGMAS * instability.sdY), cell * Math.min(firstRound.sdY, instability.sdY), MAX_CELLS_SHARED)
    });
    const buildCentre = (cell) => ({
      zx: gaussianGrid(centre.meanX, centreSdX, laterLoX, laterHiX, cell * later.sdX, MAX_CELLS_CENTRE),
      zy: gaussianGrid(centre.meanY, centreSdY, laterLoY, laterHiY, cell * later.sdY, MAX_CELLS_CENTRE)
    });
    const sharedCalls = (g) => cellCount(g.ax, g.ay);
    const centreCalls = (g) => cellCount(g.zx, g.zy) * climbs.length;
    const half = CALL_BUDGET / 2;
    const sharedGrids = finest(buildShared, sharedCalls, Math.max(CALL_BUDGET - centreCalls(buildCentre(CELL_SIZES[0])), half));
    const centreGrids = finest(buildCentre, centreCalls, Math.max(CALL_BUDGET - sharedCalls(sharedGrids), half));
    grids = { ...sharedGrids, ...centreGrids };
  }

  const addCounts = (weight, first, laterCounts, laterOffset) => {
    // total hits = first round (0 or 1) + later rounds
    for (let k = 0; k <= cap; k++) {
      const l = laterCounts[laterOffset + k];
      if (l === 0) continue;
      counts[k] += weight * (1 - first) * l;
      counts[Math.min(k + 1, cap)] += weight * first * l;
    }
  };

  if (sharesCentre) {
    const { zx, zy } = grids;
    const laterCounts = new Float64Array(states);
    for (let i = 0; i < zx.points.length; i++) {
      for (let j = 0; j < zy.points.length; j++) {
        const weight = zx.weights[i] * zy.weights[j];
        if (weight < NEGLIGIBLE_WEIGHT) continue;
        const firstZones = zoneProbabilities(firstRound.sdX, firstRound.sdY, zx.points[i], zy.points[j]);
        const firstP = sumProbability(firstZones);
        for (let z = 0; z < zoneCount; z++) zoneHits[z] += weight * firstZones[z].probability;
        for (const climb of climbs) {
          const w = weight * directionWeight;
          if (laterTrials > 0) {
            const laterZones = zoneProbabilities(later.sdX, later.sdY, zx.points[i] + climb.x, zy.points[j] + climb.y);
            for (let z = 0; z < zoneCount; z++) zoneHits[z] += w * laterTrials * laterZones[z].probability;
            binomialCounts(sumProbability(laterZones), laterTrials, cap, laterCounts, 0);
          } else {
            binomialCounts(0, 0, cap, laterCounts, 0);
          }
          addCounts(w, firstP, laterCounts, 0);
        }
      }
    }
    return { counts, zoneHits };
  }

  const { ax, ay, zx, zy } = grids;
  // the first round's zones at every A (the same for every climb direction)
  const firstZonesAt = [];
  for (let i = 0; i < ax.points.length; i++) {
    const row = [];
    for (let j = 0; j < ay.points.length; j++) {
      const zones = zoneProbabilities(firstRound.sdX, firstRound.sdY, ax.points[i], ay.points[j]);
      row.push({ zones, p: sumProbability(zones) });
      const weight = ax.weights[i] * ay.weights[j];
      for (let z = 0; z < zoneCount; z++) zoneHits[z] += weight * zones[z].probability;
    }
    firstZonesAt.push(row);
  }

  // Conditional on A = a, Z falls in each cell with the instability's own Gaussian weights.
  const toX = instability.sdX > POINT_SD ? transition(ax.points, instability.sdX, zx) : null;
  const toY = instability.sdY > POINT_SD ? transition(ay.points, instability.sdY, zy) : null;
  const pointAt = (grid, i, targetGrid) => {
    // no instability: Z = A, taken in the cell that holds it (a point distribution has the one cell, whole)
    if (targetGrid.sd === 0) return { weights: Float64Array.of(1), first: 0, last: 0 };
    const a = grid.points[i];
    const row = new Float64Array(targetGrid.points.length);
    let first = -1;
    for (let j = 0; j < targetGrid.points.length; j++) {
      if (a >= targetGrid.edges[j] && a < targetGrid.edges[j + 1]) { row[j] = 1; first = j; break; }
    }
    return { weights: row, first, last: first };
  };
  const rowsX = toX || ax.points.map((_, i) => pointAt(ax, i, zx));
  const rowsY = toY || ay.points.map((_, i) => pointAt(ay, i, zy));

  const nzx = zx.points.length, nzy = zy.points.length;
  const laterCounts = new Float64Array(nzx * nzy * states);
  const accumulated = new Float64Array(nzy * states);
  const conditional = new Float64Array(states);
  for (const climb of climbs) {
    // the later rounds' count distribution at every Z cell, and their expected zone hits
    if (laterTrials > 0) {
      for (let i = 0; i < nzx; i++) {
        for (let j = 0; j < nzy; j++) {
          const zones = zoneProbabilities(later.sdX, later.sdY, zx.points[i] + climb.x, zy.points[j] + climb.y);
          const weight = zx.weights[i] * zy.weights[j] * directionWeight;
          for (let z = 0; z < zoneCount; z++) zoneHits[z] += weight * laterTrials * zones[z].probability;
          binomialCounts(sumProbability(zones), laterTrials, cap, laterCounts, (i * nzy + j) * states);
        }
      }
    } else {
      laterCounts.fill(0);
      for (let c = 0; c < nzx * nzy; c++) laterCounts[c * states] = 1;
    }

    for (let i = 0; i < ax.points.length; i++) {
      // sum over the Z cells in x for this A: one vector of states per Z cell in y
      accumulated.fill(0);
      const rx = rowsX[i];
      if (rx.first >= 0) {
        for (let jx = rx.first; jx <= rx.last; jx++) {
          const wx = rx.weights[jx];
          if (wx < NEGLIGIBLE_WEIGHT) continue;
          const base = jx * nzy * states;
          for (let m = 0; m < nzy * states; m++) accumulated[m] += wx * laterCounts[base + m];
        }
      }
      for (let j = 0; j < ay.points.length; j++) {
        const weight = ax.weights[i] * ay.weights[j] * directionWeight;
        if (weight < NEGLIGIBLE_WEIGHT) continue;
        conditional.fill(0);
        const ry = rowsY[j];
        if (ry.first >= 0) {
          for (let jy = ry.first; jy <= ry.last; jy++) {
            const wy = ry.weights[jy];
            if (wy < NEGLIGIBLE_WEIGHT) continue;
            const base = jy * states;
            for (let k = 0; k < states; k++) conditional[k] += wy * accumulated[base + k];
          }
        }
        // Z outside the later rounds' window: no later round can hit, but the first round still can
        let covered = 0;
        for (let k = 0; k < states; k++) covered += conditional[k];
        if (covered < 1) conditional[0] += 1 - covered;
        addCounts(weight, firstZonesAt[i][j].p, conditional, 0);
      }
    }
  }
  return { counts, zoneHits };
}

// `zoneProbabilities(sdX, sdY, offsetX, offsetY)` is the target's own scoring function (the probability of a
// single round, with that dispersion about that point, landing in each of its zones), and `targetBounds` the
// target's extent about the point of aim ({ xMin, xMax, yMin, yMax }, m, y up), which limits the grid to where a
// round can hit.
//
// `pattern` is the resolved dispersion of the weapon (see full-auto-presets.js): angular standard deviations
// (rad) of the first round, of a later round about its burst's centre, and of the burst's instability; the climb
// (rad); and whether the first round shares the later rounds' centre.
export function computeFullAuto({
  nominalState, targetRange, battleZeroRange,
  aimOffsetXM = 0, aimOffsetYM = 0,
  muzzleVelocitySD, conditionErrors,
  pattern, rounds, climbDirection,
  zoneProbabilities, targetBounds
}) {
  const zeroRange = battleZeroRange ?? targetRange;
  const launchAngle = solveZeroAngle({ ...nominalState, zeroRange });
  const nominalImpact = computeImpact({ ...nominalState, launchAngle }, targetRange);

  // Per-round muzzle-velocity spread: independent for every round, mostly vertical.
  const muzzleVelocity = muzzleVelocitySD
    ? trajectoryPerturbationSD(nominalState, 'muzzleVelocity', nominalState.muzzleVelocity, muzzleVelocitySD, targetRange, launchAngle, nominalImpact)
    : { x: 0, y: 0 };
  const conditionSources = conditionContributions(nominalState, conditionErrors, targetRange, launchAngle, nominalImpact);
  const shared = combineSD(conditionSources);

  const toLinear = (angleRad) => angularSDToLinear(angleRad, targetRange);
  const firstLinear = toLinear(pattern.firstRoundSD);
  const laterLinear = toLinear(pattern.laterRoundSD);
  const instabilityLinear = toLinear(pattern.instabilitySD);
  // a round's own spread never collapses to nothing (the scoring functions divide by it)
  const firstRound = { sdX: Math.max(Math.hypot(firstLinear, muzzleVelocity.x), MIN_ROUND_SD), sdY: Math.max(Math.hypot(firstLinear, muzzleVelocity.y), MIN_ROUND_SD) };
  const later = { sdX: Math.max(Math.hypot(laterLinear, muzzleVelocity.x), MIN_ROUND_SD), sdY: Math.max(Math.hypot(laterLinear, muzzleVelocity.y), MIN_ROUND_SD) };
  const instability = { sdX: instabilityLinear, sdY: instabilityLinear };
  const climbLinear = pattern.climbRad ? angleToLinearAtRange(pattern.climbRad, targetRange) : 0;

  const offsetX = nominalImpact.windageM + aimOffsetXM;
  const offsetY = nominalImpact.dropM + aimOffsetYM;
  const centre = { meanX: offsetX, meanY: offsetY };

  const n = Math.max(1, Math.round(rounds));
  const cap = Math.min(n, HIT_COUNT_CAP);
  const directions = climbDirections(climbDirection);
  const zoneIds = zoneProbabilities(1, 1, 0, 0).map((zone) => zone.zoneId);
  const zoneCount = zoneIds.length;

  const climbs = directions.map((d) => ({ x: d.x * climbLinear, y: d.y * climbLinear }));
  const { counts, zoneHits } = solveBurst({
    rounds: n, cap, zoneCount, firstRound, later, shared, instability, centre, climbs,
    sharesCentre: Boolean(pattern.sharesCentre), zoneProbabilities, bounds: targetBounds
  });

  // atLeast[k] = probability of k or more hits; the grids cover everything that can hit, so the rest is zero hits.
  const atLeast = new Array(cap + 1).fill(0);
  atLeast[cap] = counts[cap];
  for (let k = cap - 1; k >= 1; k--) atLeast[k] = atLeast[k + 1] + counts[k];
  atLeast[0] = 1;
  const expectedHits = zoneHits.reduce((sum, hits) => sum + hits, 0);

  // Contributions to the spread of a later round (the larger share of a long burst), per axis, in m.
  const contributions = [];
  if (muzzleVelocitySD) contributions.push({ id: 'muzzleVelocity', x: muzzleVelocity.x, y: muzzleVelocity.y });
  contributions.push({ id: 'fullAutoRoundScatter', x: laterLinear, y: laterLinear });
  contributions.push({ id: 'fullAutoInstability', x: instabilityLinear, y: instabilityLinear });
  contributions.push(...conditionSources);

  // For drawing: the first round's and the later rounds' own distributions about the point of aim. A climb in
  // a known direction offsets the later rounds' centre; in a random direction it widens them instead (a uniformly
  // random direction of length r adds r^2 / 2 to the variance of each axis).
  const randomClimb = climbDirection === 'random';
  const climbVector = randomClimb ? { x: 0, y: 0 } : { x: directions[0].x * climbLinear, y: directions[0].y * climbLinear };
  const climbSpread = randomClimb ? climbLinear / SQRT_2 : 0;
  const meanLaterShare = (n - 1) / n;

  return {
    rounds: n,
    atLeast, // atLeast[k]: probability of at least k hits, k = 0 .. cap (the last is "cap or more")
    expectedHits,
    zoneHits: zoneIds.map((zoneId, i) => ({ zoneId, hits: zoneHits[i] })),
    // (a first round that shares the burst's centre also carries its instability)
    first: {
      sdX: Math.hypot(firstRound.sdX, shared.sdX, pattern.sharesCentre ? instability.sdX : 0),
      sdY: Math.hypot(firstRound.sdY, shared.sdY, pattern.sharesCentre ? instability.sdY : 0),
      offsetX, offsetY
    },
    later: {
      sdX: Math.hypot(later.sdX, instability.sdX, shared.sdX, climbSpread), sdY: Math.hypot(later.sdY, instability.sdY, shared.sdY, climbSpread),
      offsetX: offsetX + climbVector.x, offsetY: offsetY + climbVector.y
    },
    // the average point of impact of the whole burst
    meanImpact: { offsetX: offsetX + meanLaterShare * climbVector.x, offsetY: offsetY + meanLaterShare * climbVector.y },
    shared: { sdX: shared.sdX, sdY: shared.sdY },
    roundScatter: { first: firstRound, later },
    instability,
    climbM: climbLinear,
    climbDirection,
    sharesCentre: Boolean(pattern.sharesCentre),
    contributions,
    launchAngleRad: launchAngle
  };
}
