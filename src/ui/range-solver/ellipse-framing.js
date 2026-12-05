// The 95% dispersion ellipses of the Range Solver's hit probability
// (range-solver-hit-probability.js) and the framing that shows them with
// the target: shared by the scope view's zoom to ellipses and the Fire!
// pane's hit probability element, so the two picture the same thing.
//
// Geometry in metres at the target, about its point of aim (where the
// ellipses are centred), x to the right and y downwards as drawn.
import { ELLIPSE_95_FACTOR } from '../../engine/dispersion-sources.js';

// The share of the view's side the box holding the target and both
// ellipses spans.
export const ELLIPSE_VIEW_FILL = 0.9;

// Fixed, since both views draw on a light ground in every theme: the light
// theme's --conditions-error and --own-precision-error, as Hit
// Probability's illustration draws them. Dashed, `ELLIPSE_DASH` to
// `ELLIPSE_STROKE` as the scope view draws them on screen.
export const ELLIPSE_COLOURS = Object.freeze({ conditions: '#0e7490', own: '#7e22ce' });
export const ELLIPSE_STROKE = 5;
export const ELLIPSE_DASH = Object.freeze([18, 12]);

// The two ellipses' semi-axes, condition errors first as Hit Probability's
// illustration stacks them.
export function dispersionEllipses(result) {
  return [
    { kind: 'conditions', sd: result.condition },
    { kind: 'own', sd: result.own }
  ].map(({ kind, sd }) => ({ kind, rxM: ELLIPSE_95_FACTOR * sd.sdX, ryM: ELLIPSE_95_FACTOR * sd.sdY, colour: ELLIPSE_COLOURS[kind] }));
}

// The box holding the target (`artwork`, scope-target.js's shape, or null)
// and the ellipses: { x0, y0, x1, y1 } about the point of aim, or null
// when it has no extent.
export function ellipseFrameBox(artwork, ellipses) {
  const boxes = ellipses.map(({ rxM, ryM }) => [-rxM, -ryM, rxM, ryM]);
  if (artwork) {
    const x0 = -artwork.aimXM;
    const y0 = -artwork.aimYM;
    boxes.push([x0, y0, x0 + artwork.widthM, y0 + artwork.heightM]);
  }
  if (!boxes.length) return null;
  const box = {
    x0: Math.min(...boxes.map((b) => b[0])), y0: Math.min(...boxes.map((b) => b[1])),
    x1: Math.max(...boxes.map((b) => b[2])), y1: Math.max(...boxes.map((b) => b[3]))
  };
  const side = Math.max(box.x1 - box.x0, box.y1 - box.y0);
  return side > 0 && Object.values(box).every(Number.isFinite) ? box : null;
}
