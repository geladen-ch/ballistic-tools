// Scoring function for the Swiss field-shooting "CH field 'E'" target — a
// single hit/miss zone shaped like a stepped silhouette (three stacked
// rectangles, none overlapping, so summing their probabilities is safe).
// See src/targets/ch-campagne-e.json for the target's own data and
// src/engine/target-shapes.js for the shared rectangleHitProbability math.
import { rectangleHitProbability } from '../engine/target-shapes.js';

// The silhouette's rectangles about the point of aim (m: left, bottom, width, height), top to bottom.
const RECTANGLES = [
  [-0.1, 0.625, 0.2, 0.2],
  [-0.225, -0.175, 0.45, 0.8],
  [-0.15, -0.825, 0.3, 0.65]
];

export function hitProbability(sdX, sdY, offsetX, offsetY) {
  const [top, middle, bottom] = RECTANGLES.map(([x, y, w, h]) => rectangleHitProbability(x, y, w, h, sdX, sdY, offsetX, offsetY));
  return [{ zoneId: 'hit', probability: top + middle + bottom }];
}

// The silhouette's extent about the point of aim (m, x right, y up): where a round can score at all, from the
// scoring shape itself rather than any artwork (see targets.js's targetBoundsAboutAim).
export const scoringBounds = Object.freeze({
  xMin: Math.min(...RECTANGLES.map(([x]) => x)),
  xMax: Math.max(...RECTANGLES.map(([x, , w]) => x + w)),
  yMin: Math.min(...RECTANGLES.map(([, y]) => y)),
  yMax: Math.max(...RECTANGLES.map(([, y, , h]) => y + h))
});
