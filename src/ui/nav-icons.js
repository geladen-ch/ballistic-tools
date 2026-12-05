// Small line-icon set for the navigation rail/tab bar — geometric,
// stroke-based (line/circle/short-arc only, no hand-authored long path
// data), sized to inherit color from their container via `currentColor`
// so active/hover states are just a CSS color change, not a swapped icon.
import { svgEl } from '../svg.js';

const LINE = { fill: 'none', stroke: 'currentColor', 'stroke-width': '1.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round' };

function icon(size, viewBox, children) {
  return svgEl('svg', { viewBox, width: size, height: size, ...LINE }, children);
}

export function homeIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('path', { d: 'M3 9.5 10 3l7 6.5' }),
    svgEl('path', { d: 'M5 8.5V17h10V8.5' })
  ]);
}

// A gauge/dial — reads as "measuring instrument."
export function measurementIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('path', { d: 'M3 14.5a7 7 0 0 1 14 0' }),
    svgEl('line', { x1: '10', y1: '14.5', x2: '13.2', y2: '9.8' }),
    svgEl('circle', { cx: '10', cy: '14.5', r: '1.1', fill: 'currentColor', stroke: 'none' })
  ]);
}

// An open-end wrench — "Utilities." One closed outline (round-tipped
// handle, round head, straight jaw slot), built from lines and arcs only
// like the rest of this set; the head/handle proportions were tuned so the
// jaw slot still reads at the tab bar's 17px.
export function utilitiesIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('path', {
      d: 'M10.56 11.73A4.91 4.91 0 0 0 17.19 5.34L13.95 8.57L11.43 6.05L14.66 2.81A4.91 4.91 0 0 0 8.27 9.44L2.87 14.84A1.62 1.62 0 0 0 5.16 17.13Z'
    })
  ]);
}

// A trajectory arc to an impact point — echoes the app's own domain
// rather than a generic bar-chart glyph.
export function analysisIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('path', { d: 'M2.5 15.5Q7 4 11 8T17 6' }),
    svgEl('circle', { cx: '17', cy: '6', r: '1.6', fill: 'none' })
  ]);
}

export function arsenalIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('rect', { x: '4', y: '3.5', width: '10', height: '5', rx: '1' }),
    svgEl('rect', { x: '6', y: '11.5', width: '10', height: '5', rx: '1' })
  ]);
}

export function settingsIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('line', { x1: '5', y1: '3', x2: '5', y2: '17' }),
    svgEl('circle', { cx: '5', cy: '7', r: '1.6', fill: 'currentColor', stroke: 'none' }),
    svgEl('line', { x1: '10', y1: '3', x2: '10', y2: '17' }),
    svgEl('circle', { cx: '10', cy: '13', r: '1.6', fill: 'currentColor', stroke: 'none' }),
    svgEl('line', { x1: '15', y1: '3', x2: '15', y2: '17' }),
    svgEl('circle', { cx: '15', cy: '9', r: '1.6', fill: 'currentColor', stroke: 'none' })
  ]);
}

export function manualIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('rect', { x: '4', y: '2.5', width: '12', height: '15', rx: '1.5' }),
    svgEl('line', { x1: '7', y1: '7', x2: '13', y2: '7' }),
    svgEl('line', { x1: '7', y1: '10.5', x2: '13', y2: '10.5' }),
    svgEl('line', { x1: '7', y1: '14', x2: '11', y2: '14' })
  ]);
}

// Filled silhouette, not stroked like the rest of this set — deliberately
// literal (a cartoonish cartridge) rather than another abstract line mark,
// so the main "Guns" nav entry reads at a glance instead of blending into
// the abstractions around it. Still just fill:currentColor, so active/dim
// states are the same plain color swap every other icon here gets.
export function gunsIcon(size = 18) {
  return svgEl('svg', { viewBox: '0 0 100 100', width: size, height: size, fill: 'currentColor' }, [
    svgEl('path', { d: 'M50,4 C 62,4 68,20 68,32 L68,34 L32,34 L32,32 C32,20 38,4 50,4 Z' }),
    svgEl('rect', { x: '30', y: '34', width: '40', height: '46', rx: '3' }),
    svgEl('rect', { x: '26', y: '80', width: '48', height: '14', rx: '3' }),
    svgEl('rect', { x: '26', y: '88', width: '48', height: '6', rx: '2', opacity: '0.55' })
  ]);
}

// The "Custom" tab inside Guns — a pencil, reading as "hand-pick/edit"
// next to editIcon's sibling checkIcon (Done) and the reused arsenalIcon.
export function editIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('line', { x1: '4', y1: '16', x2: '14', y2: '6' }),
    svgEl('path', { d: 'M14 6 16.5 3.5 18 5 15.5 7.5 Z', fill: 'currentColor', stroke: 'none' }),
    svgEl('line', { x1: '3', y1: '17', x2: '5', y2: '15' })
  ]);
}

// "Done" — the plain checkmark that closes out Guns mode.
export function checkIcon(size = 18) {
  return icon(size, '0 0 20 20', [svgEl('path', { d: 'M4 10.5 8 14.5 16 5.5' })]);
}

// "Cancel" — leaves an editing form without saving it.
export function cancelIcon(size = 18) {
  return icon(size, '0 0 20 20', [svgEl('path', { d: 'M5 5 15 15M15 5 5 15' })]);
}

export function chevronIcon(size = 9) {
  return icon(size, '0 0 12 12', [svgEl('path', { d: 'M3 4.5 6 7.5 9 4.5' })]);
}

// Points left (collapse) by default; pass reversed=true for the
// collapsed rail's own "expand" control.
export function collapseIcon(size = 15, reversed = false) {
  const d1 = reversed ? 'M7.5 4 13 10l-5.5 6' : 'M12.5 4 7 10l5.5 6';
  return icon(size, '0 0 20 20', [svgEl('path', { d: d1 })]);
}

// A classic bullseye — Range Solver's "Target" tab (range + line-of-sight
// angle).
export function targetIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('circle', { cx: '10', cy: '10', r: '7' }),
    svgEl('circle', { cx: '10', cy: '10', r: '4' }),
    svgEl('circle', { cx: '10', cy: '10', r: '1', fill: 'currentColor', stroke: 'none' })
  ]);
}

// A sight line rising from the shooter to the target, with a small arc
// marking the angle off the horizontal and a dot at the eye — inline
// adornment for the Range Solver's LoS-angle field (range-solver-view.js),
// standing in for that field's removed text label. Redrawn from the
// original LoS-angle icon (an Inkscape export: hardcoded
// black, odd mm-based viewBox) into this module's own line-icon
// convention instead of loaded as a static file. A small hollow ring in
// the otherwise-empty upper-left corner reads as a bare degree sign (°),
// making clear the field below it is measured in degrees rather than
// just "an angle."
export function losAngleIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('line', { x1: '3', y1: '15', x2: '16', y2: '15' }),
    svgEl('path', { d: 'M3 15 13 6' }),
    svgEl('path', { d: 'M8 15A5 5 0 0 1 6.8 11.6', fill: 'none' }),
    svgEl('circle', { cx: '3', cy: '15', r: '1.2', fill: 'currentColor', stroke: 'none' }),
    svgEl('circle', { cx: '13', cy: '6', r: '1.4', fill: 'none' }),
    svgEl('circle', { cx: '3.3', cy: '3.3', r: '1.1', fill: 'none' })
  ]);
}

// A map pin — "place/location": Range Solver's Location nav item, and
// the location picker buttons elsewhere (locations/location-picker-
// button.js); also the dim decoration before the Fire! pane's location
// name.
export function locationIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('path', { d: 'M10 18s6-6.2 6-10.5A6 6 0 0 0 4 7.5C4 11.8 10 18 10 18Z' }),
    svgEl('circle', { cx: '10', cy: '7.5', r: '2' })
  ]);
}

// A frame split into panes — the Range Solver's Layout nav item (which
// elements the Fire! pane shows). Deliberately not a gear, which is the
// app's Settings.
export function layoutIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('rect', { x: '3', y: '3', width: '14', height: '14', rx: '1.5' }),
    svgEl('line', { x1: '8.5', y1: '3', x2: '8.5', y2: '17' }),
    svgEl('line', { x1: '8.5', y1: '10', x2: '17', y2: '10' })
  ]);
}

// A thermometer — Range Solver's "Atmosphere" tab (temperature/pressure/
// altitude/humidity). Deliberately not the same gauge/dial motif
// measurementIcon() already uses, to avoid the two reading as the same
// concept.
export function atmosphereIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('rect', { x: '8', y: '3', width: '4', height: '10', rx: '2' }),
    svgEl('circle', { cx: '10', cy: '15', r: '3', fill: 'none' }),
    svgEl('line', { x1: '10', y1: '5', x2: '10', y2: '14', 'stroke-width': '2' })
  ]);
}

// An open door frame with an arrow passing through it — "Exit solver"
// (leaving the section entirely, back to Home), reading distinctly from
// checkIcon's plain checkmark ("Done," confirming a Guns selection).
export function exitIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('path', { d: 'M9 3H4v14h5' }),
    svgEl('line', { x1: '8', y1: '10', x2: '17', y2: '10' }),
    svgEl('path', { d: 'M13.5 6.5 17 10l-3.5 3.5' })
  ]);
}

// A magnifying glass with a +/- in the lens — location-placement-view.js's
// own Zoom In/Zoom Out nav buttons.
export function zoomInIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('circle', { cx: '8.5', cy: '8.5', r: '5.5' }),
    svgEl('line', { x1: '12.7', y1: '12.7', x2: '18', y2: '18' }),
    svgEl('line', { x1: '8.5', y1: '6', x2: '8.5', y2: '11' }),
    svgEl('line', { x1: '6', y1: '8.5', x2: '11', y2: '8.5' })
  ]);
}

export function zoomOutIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('circle', { cx: '8.5', cy: '8.5', r: '5.5' }),
    svgEl('line', { x1: '12.7', y1: '12.7', x2: '18', y2: '18' }),
    svgEl('line', { x1: '6', y1: '8.5', x2: '11', y2: '8.5' })
  ]);
}

export function hamburgerIcon(size = 20) {
  return icon(size, '0 0 20 20', [
    svgEl('line', { x1: '3', y1: '6', x2: '17', y2: '6' }),
    svgEl('line', { x1: '3', y1: '10', x2: '17', y2: '10' }),
    svgEl('line', { x1: '3', y1: '14', x2: '17', y2: '14' })
  ]);
}

// The app's own reticle mark (app-icons/icon.svg), redrawn inline so it can
// take `currentColor` and sit at nav-icon sizes — used as the brand mark
// when the rail is collapsed and there's no room for the wordmark.
export function reticleIcon(size = 20) {
  return icon(size, '0 0 20 20', [
    svgEl('circle', { cx: '10', cy: '10', r: '6.5', fill: 'none' }),
    svgEl('circle', { cx: '10', cy: '10', r: '2.6', fill: 'none' }),
    svgEl('line', { x1: '10', y1: '1.5', x2: '10', y2: '4.5' }),
    svgEl('line', { x1: '10', y1: '15.5', x2: '10', y2: '18.5' }),
    svgEl('line', { x1: '1.5', y1: '10', x2: '4.5', y2: '10' }),
    svgEl('line', { x1: '15.5', y1: '10', x2: '18.5', y2: '10' })
  ]);
}

// A classic mil-dot centre — the Range Solver's scope view toggle: a thin
// crosshair with two dots on each arm and heavy posts at the ends.
export function scopeViewIcon(size = 18) {
  const dot = (cx, cy) => svgEl('circle', { cx, cy, r: '1', fill: 'currentColor', stroke: 'none' });
  const post = (x1, y1, x2, y2) => svgEl('line', { x1, y1, x2, y2, 'stroke-width': '3', 'stroke-linecap': 'butt' });
  return icon(size, '0 0 20 20', [
    svgEl('line', { x1: '4', y1: '10', x2: '16', y2: '10', 'stroke-width': '1' }),
    svgEl('line', { x1: '10', y1: '4', x2: '10', y2: '16', 'stroke-width': '1' }),
    post('0.5', '10', '4', '10'), post('16', '10', '19.5', '10'),
    post('10', '0.5', '10', '4'), post('10', '16', '10', '19.5'),
    dot('7', '10'), dot('13', '10'), dot('10', '7'), dot('10', '13')
  ]);
}

// A magnifying glass with a small crosshair in the lens — the scope
// view's zoom to reticle.
export function zoomToReticleIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('circle', { cx: '8.5', cy: '8.5', r: '5.5' }),
    svgEl('line', { x1: '12.7', y1: '12.7', x2: '18', y2: '18' }),
    svgEl('line', { x1: '8.5', y1: '5.2', x2: '8.5', y2: '11.8', 'stroke-width': '1' }),
    svgEl('line', { x1: '5.2', y1: '8.5', x2: '11.8', y2: '8.5', 'stroke-width': '1' }),
    svgEl('circle', { cx: '8.5', cy: '8.5', r: '1.1', fill: 'currentColor', stroke: 'none' })
  ]);
}

// The Range Solver scope view's two aiming-point modes, as one reticle
// shown two ways: Hold — the target sits off both axes, everything held;
// Dial elevation — the vertical part has gone up on the turret (the arrow
// above), only the windage hold is left, on the horizontal axis.
function aimModeReticle() {
  return [
    svgEl('circle', { cx: '10', cy: '11', r: '7.4' }),
    svgEl('line', { x1: '10', y1: '3.6', x2: '10', y2: '18.4', 'stroke-width': '1' }),
    svgEl('line', { x1: '2.6', y1: '11', x2: '17.4', y2: '11', 'stroke-width': '1' })
  ];
}

export function holdIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    ...aimModeReticle(),
    svgEl('line', { x1: '9.2', y1: '11.8', x2: '7.4', y2: '13.6', 'stroke-width': '1.2' }),
    svgEl('circle', { cx: '6.2', cy: '14.8', r: '1.7', fill: 'currentColor', stroke: 'none' })
  ]);
}

const filledDot = (cx, cy, r) => svgEl('circle', { cx, cy, r, fill: 'currentColor', stroke: 'none' });

// The scope view's holdover mark: the aiming ring off the crosshair's
// centre, its leads back to both axes.
export function holdoverMarkIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('line', { x1: '6', y1: '1.5', x2: '6', y2: '18.5', 'stroke-width': '1' }),
    svgEl('line', { x1: '1.5', y1: '6', x2: '18.5', y2: '6', 'stroke-width': '1' }),
    svgEl('line', { x1: '13', y1: '9.4', x2: '13', y2: '6', 'stroke-width': '1' }),
    svgEl('line', { x1: '9.6', y1: '13', x2: '6', y2: '13', 'stroke-width': '1' }),
    svgEl('circle', { cx: '13', cy: '13', r: '3.4' }),
    filledDot('13', '13', '1.1')
  ]);
}

// The scope view's BDC range labels: a vertical stadia, its marks below
// the centre each with a range beside it (a short bar).
export function bdcOverlayIcon(size = 18) {
  const bar = (y, x2) => svgEl('line', { x1: '10.5', y1: y, x2, y2: y, 'stroke-width': '2.2' });
  return icon(size, '0 0 20 20', [
    svgEl('line', { x1: '6', y1: '1.5', x2: '6', y2: '18.5', 'stroke-width': '1' }),
    svgEl('line', { x1: '2', y1: '4', x2: '10', y2: '4', 'stroke-width': '1' }),
    filledDot('6', '8.5', '1.4'), bar('8.5', '15'),
    filledDot('6', '12.5', '1.4'), bar('12.5', '17'),
    filledDot('6', '16.5', '1.4'), bar('16.5', '17')
  ]);
}

// The scope view's target: a torso silhouette.
export function scopeTargetIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('path', { d: 'M3.5 18V9H7V2.5h6V9h3.5v9z', fill: 'currentColor', 'fill-opacity': '0.35' })
  ]);
}

// The scope view's zoom to ellipses: the two 95% dispersion ellipses,
// one wide (the condition errors, wind first of all) and one upright (the
// shooter's own), dashed as drawn, about the point of aim.
export function dispersionEllipsesIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('ellipse', { cx: '10', cy: '10', rx: '8.2', ry: '3.6', 'stroke-dasharray': '2.6 1.6' }),
    svgEl('ellipse', { cx: '10', cy: '10', rx: '3.4', ry: '7.6', 'stroke-dasharray': '2.6 1.6' }),
    filledDot('10', '10', '1.3')
  ]);
}

// The scope view's wind holds: a gust over a row of holds either side of
// the one with no crosswind, the outer ones (the reference wind) larger.
export function windHoldsIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    svgEl('path', { d: 'M2 4.5h9.5a2 2 0 1 0-2-2' }),
    svgEl('path', { d: 'M2 8.5h12.5a2 2 0 1 1-2 2' }),
    filledDot('10', '15.5', '1.2'),
    filledDot('6.8', '15.5', '1'), filledDot('13.2', '15.5', '1'),
    filledDot('3', '15.5', '1.6'), filledDot('17', '15.5', '1.6')
  ]);
}

export function dialElevationIcon(size = 18) {
  return icon(size, '0 0 20 20', [
    ...aimModeReticle(),
    svgEl('line', { x1: '9', y1: '11', x2: '7.9', y2: '11', 'stroke-width': '1.2' }),
    svgEl('circle', { cx: '6.2', cy: '11', r: '1.7', fill: 'currentColor', stroke: 'none' }),
    svgEl('path', { d: 'M10 3.2V0.9M8.7 2.2 10 0.9 11.3 2.2', 'stroke-width': '1.3' })
  ]);
}
