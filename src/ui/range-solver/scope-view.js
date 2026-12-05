// The Range Solver's scope view: the active rifle's reticle as seen
// through its scope at a magnification set on a zoom ring, with the
// solved shot's aiming point marked on it. No pan — the reticle centre is
// always the view's centre. Light glass and black reticle in every
// theme, the scope's black rim round the field, as the Reticle Designer
// and the thumbnails draw it; the square's corners beyond the rim are the
// pane's own.
//
// The optics are the scope's own (scope-record.js's scopeOptics), never
// the reticle's reference scope. The maths is reticle/sight-picture.js.
//
// setOptic({ scope, reticle } | null), setShot({ elevationRad, windageRad,
// crosswindMs, rangeM } | null) — the readout's correction as angles: what
// to draw; the wind's crosswind part (m/s, positive from the right), for
// the Upwind BDC range display; and the target's range, for the wind
// holds on the aiming mark's level and the target's size.
//
// setTarget(artwork | null) — the target (scope-target.js), drawn on the
// glass under the reticle with its point of aim on the aiming point, at
// its true size for its range and the zoom. Offered with the `target`
// option, with a toggle in the top-right corner.
//
// setHitProbability(result | null) — the shot's hit probability
// (range-solver-hit-probability.js), shown with the target: "first/
// corrected %" over the reticle in the top-right quadrant, mirroring the
// magnification's place. With it, a second toggle beside the target's,
// zoom to ellipses: the two 95% dispersion ellipses (own, condition
// errors) round the point of aim, and the whole field — glass, target,
// reticle — panned and magnified so the box holding the target and both
// ellipses spans ELLIPSE_VIEW_FILL of the square, no longer bounded by the
// field of view (glass over the whole square, no rim). Meanwhile the zoom
// is frozen (ring, pinch and wheel, zoom to reticle all off, their
// magnification readouts hidden) and of the overlays only the wind holds
// are drawn, on the aiming mark's level. wantsHitProbability() says
// whether a result would be shown; `onHitProbabilityWanted` is called
// when that may have changed.
//
// The mode switch's buttons say what is held; with neither on, elevation
// and windage are both dialed and the aiming point is the centre.
//
// The zoom ring stands beside the reticle, or lies below it so the
// reticle gets the full width, or is hidden — the caller's `ringPosition`:
// the Range Solver's is its scope ring position setting
// (range-solver-prefs.js), any other view's Automatic. With `fitBox` (the
// Range Solver's Fire! pane) the view fills its own box: "Automatic" puts
// the ring wherever the reticle comes out larger in that box, and the
// reticle is sized to fit it, re-decided whenever the box changes.
// Without it (the Printable card), "Automatic" means below on the mobile
// chrome in portrait, re-decided when the orientation or the viewport
// width crosses that chrome's breakpoint. Hidden leaves pinch and wheel to
// zoom a variable scope, the magnification written over the reticle in
// the top-left quadrant, in the reticle overlay colour.
//
// Zoom to reticle (fixed scopes only, reticle/reticle-zoom.js): a toggle
// in the bottom-right corner magnifies the whole field — glass, reticle,
// rim and the clip circle with them — about the centre, at first so the
// reticle fills it, then as set with − / + beside the toggle; the circle
// may grow past the square. The aiming mark and the off-field arrow keep
// their size.
//
// Pinch and wheel over the square (zoom-gestures.js) zoom as the controls
// do and within their limits, always about the centre: a variable scope's
// ring, or a fixed scope's zoom to reticle while it is on; otherwise they
// are left to the page. A pinch scales the zoom; the wheel adds a tenth a
// notch at every zoom, stopping on any whole zoom it would jump over.
//
// Overlays, three toggles in a row in the bottom-left corner, each
// remembered (range-solver-prefs.js):
// - Holdover mark: the aiming mark, and the off-field arrow standing in
//   for it. Offered for every reticle.
// - BDC range labels (reticle/bdc-overlay.js), for a reticle with BDC
//   marks: each mark labelled with the range it holds for — a dot on the
//   mark's level, moved across by spin drift, marks its hold. In Dial
//   elevation the centre holds for the target's range, the elevation for
//   it being on the turret, and the marks below it for that elevation
//   plus their own. Where the ranges go is the BDC range display setting:
//   Callout (in a lane by the square's right edge, joined to the marks by
//   leaders — bdc-callouts.js), Below (under each hold) or Upwind (beside
//   it, on the side the wind comes from, that side's wind holds left
//   out).
// - Wind holds, offered while either of the others is on: crosswind holds
//   either side of a hold, a dot every quarter of the reference wind up
//   to one and a half times it, the reference larger — on every BDC
//   mark's level with the range labels on, otherwise on the aiming mark's
//   level, round its hold with no crosswind (itself a dot). Above the
//   row, while they are drawn, the reference crosswind in the user's
//   unit.
// The trajectory both read is the caller's (setBdcTables, asked for
// through onBdcChange whenever wantsBdcTables() may have changed); the
// ranges follow the zoom, true for the subtensions at it.
//
// Settings' reticle overlay colour (range-solver-prefs.js) colours all of
// it — vermillion, blue, or Auto's choice between them for the reticle's
// illumination — and its shape draws holds as dots or as upright hashes,
// a hold point (the aiming mark's centre, a BDC mark's own) then a small
// cross.
import { el, clear } from '../../dom.js';
import { svgEl } from '../../svg.js';
import { t } from '../../i18n.js';
import {
  scopeTargetIcon, holdIcon, dialElevationIcon, zoomToReticleIcon, bdcOverlayIcon, holdoverMarkIcon, windHoldsIcon,
  dispersionEllipsesIcon
} from '../nav-icons.js';
import { fmt } from '../../reticle/render.js';
import { scopeOptics } from '../../scope-record.js';
import {
  aimAngle, sightPicture, ringRange, settleZoom, initialZoom, zoomLabel, subtensionFactor, toReticleSubtension
} from '../../reticle/sight-picture.js';
import {
  isScopeTargetOn, setScopeTargetOn, isScopeEllipsesOn, setScopeEllipsesOn, getScopeAimMode, setScopeAimMode, isScopeBdcOverlayOn, setScopeBdcOverlayOn,
  isScopeHoldoverOn, setScopeHoldoverOn, isScopeWindHoldsOn, setScopeWindHoldsOn, getReticleOverlayColor, reticleOverlayHex, getReticleOverlayShape, getBdcRangeDisplay
} from '../../range-solver-prefs.js';
import { calloutLayout, CAP_HEIGHT, LEADER_STROKE } from './bdc-callouts.js';
import { bdcLevels, bdcOverlay, windHolds } from '../../reticle/bdc-overlay.js';
import { displayChoice, toDisplayUnit } from '../../display-units.js';
import { ILLUMINATION_COLOURS } from '../../reticle/model.js';
import { reticleElementLayer, illuminationClass } from '../reticle-scene.js';
import { zoomRingSlider } from '../zoom-ring-slider.js';
import { zoomGestures, wheelStepZoom } from '../zoom-gestures.js';
import {
  reticleZoomExtent, reticleZoomFit, stepReticleZoom, RETICLE_ZOOM_MIN, RETICLE_ZOOM_MAX
} from '../../reticle/reticle-zoom.js';
import { linearToAngleAtRange, fractionToPercent } from '../../quantity.js';
import {
  ELLIPSE_VIEW_FILL, ELLIPSE_STROKE, ELLIPSE_DASH, dispersionEllipses, ellipseFrameBox
} from './ellipse-framing.js';

// The aiming modes with a button; 'dial' is neither.
const BUTTON_MODES = ['hold', 'dialElevation'];

// Drawing units: the canvas and the field circle's radius within it.
const SIZE = 1000;
const HALF = SIZE / 2;
const FIT_RADIUS = 490;
// Imported strokes thinner than this many drawing units are drawn at it.
const MIN_STROKE = 3;
// The aiming mark, in drawing units: ring radius, centre dot, strokes.
const MARK_RADIUS = 22;
const MARK_DOT = 5;
const MARK_STROKE = 6;
const LEAD_STROKE = 2.5;
const HALO = 5;
// The off-field arrow: tip and base distance from the centre, half width.
const ARROW_TIP = FIT_RADIUS - 12;
const ARROW_BASE = FIT_RADIUS - 70;
const ARROW_HALF_WIDTH = 26;
// The aiming mark's centre as a cross (the hashes shape), unhaloed: half
// its arm and its stroke, in drawing units.
const MARK_CROSS = 9;
const MARK_CROSS_STROKE = 3;
// The aiming mark's ring's halo, in drawing units.
const MARK_RING_HALO = HALO / 2;
// The BDC overlay, in drawing units: dot radii (a mark's own, a crosswind
// hold's, the reference's); for the hashes shape a mark's cross (half its
// arm, its stroke) and the crosswind holds' upright hashes (their length,
// hanging from the mark's level, and their stroke; the reference's longer
// and thicker); their halo, and the range label's full size.
const BDC_DOT = 5;
const BDC_WIND_DOT = 3.5;
const BDC_WIND_DOT_MAJOR = 6.5;
const BDC_CROSS = 7;
const BDC_CROSS_STROKE = 2.5;
const BDC_HASH = 15;
const BDC_HASH_STROKE = 3;
const BDC_HASH_MAJOR = 20;
const BDC_HASH_MAJOR_STROKE = 6;
const BDC_HALO = 1.25;
const BDC_LABEL_SIZE = 36;
// Labels crowding each other shrink down to this share of their size
// before any is left out.
const BDC_LABEL_MIN_SCALE = 0.75;
// The label's outline, as a share of its size.
const BDC_LABEL_OUTLINE = 7.5 / 36;
// The least distance between two labels' baselines, in label sizes.
const BDC_LABEL_PITCH = 1.1;

// The Callout display's leaders as drawn: the stroke's halo (the stroke
// itself is bdc-callouts.js's).
const BDC_LEADER_HALO = 1.5;
// The corners' controls (screen pixels, from the square's corner, their
// largest extent — every control shown, the zoom to reticle steps and
// the reference wind included): where the square's layout can't be
// measured (tests), what the Callout display's numbers keep out of and
// its leaders route round in a corner whose controls are shown. Measured
// otherwise, so a hidden control keeps nothing out.
const BDC_CONTROL_ZONES_PX = {
  topLeft: { width: 72, height: 40 },
  topRight: { width: 74, height: 40 },
  bottomLeft: { width: 98, height: 64 },
  bottomRight: { width: 104, height: 64 }
};
// The square's width on screen when it can't be measured (tests).
const FALLBACK_SQUARE_PX = 560;
// The Upwind display: the gap between a mark's hold and its range.
const BDC_UPWIND_GAP = 6;
// The magnification written over the reticle with the ring hidden: centred
// on the top-left quadrant's centroid (4/(3π) of the field radius out
// along each axis), its size and outline in drawing units.
const ZOOM_LABEL_OFFSET = (4 / (3 * Math.PI)) * FIT_RADIUS;
const ZOOM_LABEL_SIZE = 48;
const ZOOM_LABEL_OUTLINE = 8;

// The mobile chrome's width breakpoint (layout.css's max-width: 780px,
// overridden either way by display-mode-prefs.js's force-mobile /
// force-desktop class on <html>).
const NARROW_QUERY = '(max-width: 780px)';
const PORTRAIT_QUERY = '(orientation: portrait)';

const mediaQuery = (query) => (typeof matchMedia === 'function' ? matchMedia(query) : null);

function isMobileChrome(narrow) {
  const classes = typeof document !== 'undefined' ? document.documentElement?.classList : null;
  if (classes?.contains('force-mobile')) return true;
  if (classes?.contains('force-desktop')) return false;
  return !!narrow?.matches;
}

// Whether the ring lies below the reticle, for a scope ring position.
// Below always applies; Automatic only on the mobile chrome in portrait.
function ringBelow(position, narrow, portrait) {
  if (position === 'below') return true;
  if (position === 'auto') return !!portrait?.matches && isMobileChrome(narrow);
  return false;
}

// The last zoom, and zoom to reticle's state ({ on, zoom }), per scope
// id, for the page lifetime.
const zoomByScope = new Map();
const reticleZoomByScope = new Map();

// Where a scope view keeps its settings: the overlay toggles, the aiming
// mode, and per scope id the zoom and zoom to reticle's state. The Range
// Solver's: its remembered preferences (range-solver-prefs.js) and the
// page-lifetime maps above. A caller with settings of its own (the
// Printable card, printable-card-state.js) passes an object of the same
// shape as the `settings` option.
export const rangeSolverScopeSettings = {
  bdcOn: isScopeBdcOverlayOn,
  setBdcOn: setScopeBdcOverlayOn,
  holdoverOn: isScopeHoldoverOn,
  setHoldoverOn: setScopeHoldoverOn,
  windOn: isScopeWindHoldsOn,
  setWindOn: setScopeWindHoldsOn,
  targetOn: isScopeTargetOn,
  setTargetOn: setScopeTargetOn,
  ellipsesOn: isScopeEllipsesOn,
  setEllipsesOn: setScopeEllipsesOn,
  aimMode: getScopeAimMode,
  setAimMode: setScopeAimMode,
  zoomFor: (scopeId) => zoomByScope.get(scopeId),
  setZoomFor: (scopeId, z) => { zoomByScope.set(scopeId, z); },
  reticleZoomFor: (scopeId) => reticleZoomByScope.get(scopeId),
  setReticleZoomFor: (scopeId, value) => { reticleZoomByScope.set(scopeId, value); }
};

let clipCounter = 0;

// ---- Print styling (exportPrintSvg) ----
//
// Text is written at this many times its size under the inverse scale.
const PRINT_TEXT_SCALE = 10;
// The reticle's hairline, which the screen draws one fixed screen width
// wide (.reticle-shape, non-scaling), and the rim's, in drawing units of
// the unscaled square.
const PRINT_HAIRLINE = 1.2;
const PRINT_RIM = 2;
const PRINT_HALO_OPACITY = { 'scope-view-bdc-wind-halo': 0.25, 'scope-view-bdc-mark-halo': 0.75 };
const PRINT_DEFAULT_HALO_OPACITY = 0.85;

// The product of the scale() factors in a transform attribute (the view
// only ever scales uniformly about the centre).
function transformScale(transform) {
  let s = 1;
  for (const m of String(transform || '').matchAll(/scale\(\s*([-\d.eE+]+)/g)) s *= Number(m[1]);
  return Number.isFinite(s) && s > 0 ? s : 1;
}

function setAttrs(node, attrs) {
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
}

// Writes each node's on-screen look as attributes, recursively. `scale`:
// drawing units per local unit of `node`'s parent.
function printStyle(node, scale, inks) {
  const { reticleInk, overlayInk, fontFamily } = inks;
  for (const child of [...node.children]) {
    const classes = (child.getAttribute('class') || '').split(/\s+/).filter(Boolean);
    const has = (c) => classes.includes(c);
    child.removeAttribute('class');
    child.removeAttribute('role');
    child.removeAttribute('aria-label');
    const local = scale * transformScale(child.getAttribute('transform'));
    const haloOpacity = classes.map((c) => PRINT_HALO_OPACITY[c]).find((v) => v !== undefined) ?? PRINT_DEFAULT_HALO_OPACITY;
    if (has('reticle-outside') || has('scope-view-zoom-label')) { child.remove(); continue; }
    if (has('reticle-glass')) setAttrs(child, { fill: '#ffffff', stroke: 'none' });
    else if (has('reticle-rim')) setAttrs(child, { fill: 'none', stroke: reticleInk, 'stroke-width': PRINT_RIM / local });
    else if (has('reticle-shape')) {
      if (has('stroked')) setAttrs(child, { fill: 'none', stroke: reticleInk });
      else setAttrs(child, { fill: reticleInk, stroke: reticleInk, 'stroke-width': PRINT_HAIRLINE / local });
    } else if (has('scope-view-bdc-dot') || has('scope-view-bdc-wind')) setAttrs(child, { fill: overlayInk, stroke: 'none' });
    else if (has('scope-view-bdc-halo')) setAttrs(child, { fill: 'none', stroke: '#ffffff', 'stroke-opacity': haloOpacity });
    else if (has('scope-view-bdc-hash') || has('scope-view-bdc-cross') || has('scope-view-mark-cross')) {
      setAttrs(child, { fill: 'none', stroke: overlayInk, 'stroke-linecap': 'butt' });
    } else if (has('scope-view-stroke-halo')) {
      setAttrs(child, { fill: 'none', stroke: '#ffffff', 'stroke-opacity': haloOpacity, 'stroke-linecap': 'square' });
    } else if (has('scope-view-bdc-leader')) setAttrs(child, { fill: 'none', stroke: overlayInk, 'stroke-linejoin': 'round' });
    else if (has('scope-view-bdc-label')) {
      printLabel(child, overlayInk, fontFamily);
      continue;
    }
    if (child.tagName.toLowerCase() === 'clippath') continue;
    printStyle(child, local, inks);
  }
}

// A range number: white outline under black figures, as two copies (the
// PDF renderer has no paint-order), each at PRINT_TEXT_SCALE times its size
// under the inverse scale.
function printLabel(text, ink, fontFamily) {
  const k = PRINT_TEXT_SCALE;
  const num = (name) => Number(text.getAttribute(name));
  const outline = num('stroke-width');
  setAttrs(text, {
    transform: `scale(${1 / k})`, x: num('x') * k, y: num('y') * k, 'font-size': num('font-size') * k,
    'font-family': fontFamily, 'font-weight': 700
  });
  text.removeAttribute('stroke-width');
  const halo = text.cloneNode(true);
  setAttrs(halo, { fill: '#ffffff', stroke: '#ffffff', 'stroke-opacity': PRINT_DEFAULT_HALO_OPACITY, 'stroke-width': (Number.isFinite(outline) ? outline : 0) * k, 'stroke-linejoin': 'round' });
  setAttrs(text, { fill: ink, stroke: 'none' });
  text.parentNode.insertBefore(halo, text);
}

// `settings`: see rangeSolverScopeSettings. `aimMode`: a fixed aiming
// mode ('hold' or 'dialElevation') with its switch left out, or null for
// the switch. `holdover`: whether the holdover mark is offered at all.
// `target`: whether drawing the target is (and with it the hit
// probability and zoom to ellipses; `settings` then needs ellipsesOn and
// setEllipsesOn). `fitBox`: size the reticle and place the ring from the view's own box.
// `ringPosition`: 'auto', 'beside', 'below' or 'hidden' (see the module
// comment).
export function scopeView({
  onBdcChange = () => {}, onHitProbabilityWanted = () => {}, settings = rangeSolverScopeSettings, aimMode = null, holdover = true, target = false,
  fitBox = false, ringPosition = 'auto'
} = {}) {
  clipCounter += 1;
  const clipId = `scope-view-clip-${clipCounter}`;
  const markClipId = `scope-view-mark-clip-${clipCounter}`;

  let optic = null; // { scope, reticle, optics, range, buildRadius, reticleZoomFit, bdcLevels }
  let shot = null;
  let bdcOn = settings.bdcOn();
  let holdoverOn = holdover && settings.holdoverOn();
  let windOn = settings.windOn();
  let targetOn = target && settings.targetOn();
  let targetArtwork = null;
  let targetNode = null;
  let ellipsesOn = target && settings.ellipsesOn();
  let hitProbability = null;
  // Zoom to ellipses' framing as last drawn ({ m, cx, cy }), or null while
  // the view is not zoomed to ellipses — what the zoom controls check.
  let ellipseView = null;
  // Settings' reticle overlay colour and shape, read once: Settings is a
  // page of its own, so they can't change under a mounted view.
  const overlayColor = getReticleOverlayColor();
  const hashes = getReticleOverlayShape() === 'hashes';
  const bdcDisplay = getBdcRangeDisplay();
  let bdcTables = null;
  let zoom = NaN;
  // Zoom to reticle: on or off, and the magnification it adds while on
  // (NaN until first switched on for the scope).
  let reticleZoomOn = false;
  let reticleZoom = NaN;
  let mode = aimMode ?? settings.aimMode();

  const fieldCircle = (cls) => svgEl('circle', { class: cls, cx: fmt(HALF), cy: fmt(HALF), r: fmt(FIT_RADIUS) });
  const zoomGroup = svgEl('g', { class: 'scope-view-zoom' });
  const markLayer = svgEl('g', { class: 'scope-view-mark' });
  const bdcLayer = svgEl('g', { class: 'scope-view-bdc' });
  const arrowLayer = svgEl('g', { class: 'scope-view-arrow' });
  // The field magnified by zoom to reticle; its clip path is in its own
  // user space, so the clip circle scales with it. The mark sits outside
  // it, at screen size, under a clip circle of the magnified radius.
  const targetLayer = svgEl('g', { class: 'scope-view-target', 'clip-path': `url(#${clipId})` });
  const ellipseLayer = svgEl('g', { class: 'scope-view-ellipses', 'clip-path': `url(#${clipId})` });
  // The glass, the rim and the field's clip circle — which zoom to
  // ellipses widens to the whole square.
  const glassCircle = fieldCircle('reticle-glass');
  const rimCircle = fieldCircle('reticle-rim');
  const fieldClipCircle = fieldCircle('');
  const fieldGroup = svgEl('g', { class: 'scope-view-field' }, [
    glassCircle,
    ...(target ? [targetLayer, ellipseLayer] : []),
    svgEl('g', { 'clip-path': `url(#${clipId})` }, [zoomGroup]),
    rimCircle
  ]);
  const markClipCircle = fieldCircle('');
  // The Callout display's numbers and leaders, free to use the square
  // outside the field.
  const calloutLayer = svgEl('g', { class: 'scope-view-bdc-callouts' });
  // The magnification with the ring hidden; under the overlays.
  const ringHidden = ringPosition === 'hidden';
  const zoomLabelText = svgEl('text', {
    class: 'scope-view-zoom-label', x: fmt(HALF - ZOOM_LABEL_OFFSET), y: fmt(HALF - ZOOM_LABEL_OFFSET + (CAP_HEIGHT * ZOOM_LABEL_SIZE) / 2),
    'font-size': fmt(ZOOM_LABEL_SIZE), 'stroke-width': fmt(ZOOM_LABEL_OUTLINE), 'text-anchor': 'middle'
  });
  zoomLabelText.style.display = 'none';
  // The hit probability, mirroring the magnification across the vertical axis.
  const hitProbabilityText = svgEl('text', {
    class: 'scope-view-zoom-label scope-view-hit-probability', x: fmt(HALF + ZOOM_LABEL_OFFSET),
    y: fmt(HALF - ZOOM_LABEL_OFFSET + (CAP_HEIGHT * ZOOM_LABEL_SIZE) / 2),
    'font-size': fmt(ZOOM_LABEL_SIZE), 'stroke-width': fmt(ZOOM_LABEL_OUTLINE), 'text-anchor': 'middle'
  });
  hitProbabilityText.style.display = 'none';
  const svg = svgEl('svg', {
    viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'scope-view-canvas', role: 'img', 'aria-label': t('rangeSolver.scopeView.canvasLabel')
  }, [
    svgEl('defs', {}, [
      svgEl('clipPath', { id: clipId }, [fieldClipCircle]),
      svgEl('clipPath', { id: markClipId }, [markClipCircle])
    ]),
    svgEl('circle', { class: 'reticle-outside', cx: fmt(HALF), cy: fmt(HALF), r: fmt(HALF) }),
    fieldGroup,
    zoomLabelText,
    hitProbabilityText,
    svgEl('g', { 'clip-path': `url(#${markClipId})` }, [bdcLayer, markLayer]),
    calloutLayer,
    arrowLayer
  ]);
  // The square the reticle is drawn in. Its corners, outside the field
  // circle, hold controls laid over it: the aiming-point mode switch top
  // left, the target's toggle top right, the overlays bottom left, and
  // zoom to reticle with its magnification label bottom right.
  const corner = el('div', { class: 'scope-view-corner' });
  const cornerLeft = el('div', { class: 'scope-view-corner-left' });
  const reticleZoomValue = el('span', { class: 'scope-view-reticle-zoom-value' });
  const reticleZoomName = t('rangeSolver.scopeView.reticleZoom');
  const reticleZoomButton = el('button', {
    type: 'button', class: 'icon-button scope-view-reticle-zoom-toggle', 'aria-pressed': 'false',
    title: reticleZoomName, 'aria-label': reticleZoomName
  }, [zoomToReticleIcon(20)]);
  function rememberReticleZoom() {
    settings.setReticleZoomFor(optic.scope.id, { on: reticleZoomOn, zoom: Number.isFinite(reticleZoom) ? reticleZoom : null });
    scheduleRender();
  }
  reticleZoomButton.addEventListener('click', () => {
    if (!optic?.reticleZoomFit || ellipseView) return;
    reticleZoomOn = !reticleZoomOn;
    if (reticleZoomOn && !Number.isFinite(reticleZoom)) reticleZoom = optic.reticleZoomFit;
    rememberReticleZoom();
  });
  const reticleZoomStep = (direction, key, text) => {
    const name = t(`rangeSolver.scopeView.${key}`);
    const button = el('button', { type: 'button', class: 'scope-view-segment', title: name, 'aria-label': name }, [text]);
    button.addEventListener('click', () => {
      if (!optic?.reticleZoomFit || !reticleZoomOn || ellipseView) return;
      reticleZoom = stepReticleZoom(reticleZoom, direction, optic.reticleZoomFit);
      rememberReticleZoom();
    });
    return button;
  };
  const reticleZoomOut = reticleZoomStep(-1, 'reticleZoomOut', '−');
  const reticleZoomIn = reticleZoomStep(1, 'reticleZoomIn', '+');
  const reticleZoomSteps = el('div', {
    class: 'scope-view-segmented scope-view-reticle-zoom-steps', role: 'group', 'aria-label': reticleZoomName
  }, [reticleZoomOut, reticleZoomIn]);
  const cornerBottomRight = el('div', { class: 'scope-view-corner-bottom-right' }, [
    reticleZoomValue,
    el('div', { class: 'scope-view-reticle-zoom-row' }, [reticleZoomSteps, reticleZoomButton])
  ]);
  cornerBottomRight.style.display = 'none';
  const overlayToggle = (key, cls, icon, flip) => {
    const name = t(`rangeSolver.scopeView.${key}`);
    const button = el('button', {
      type: 'button', class: `icon-button scope-view-overlay-toggle ${cls}`, 'aria-pressed': 'false', title: name, 'aria-label': name
    }, [icon(20)]);
    button.addEventListener('click', () => {
      if (button.disabled) return;
      flip();
      onBdcChange();
      scheduleRender();
    });
    return button;
  };
  const holdoverButton = overlayToggle('holdoverMark', 'scope-view-holdover-toggle', holdoverMarkIcon, () => {
    holdoverOn = !holdoverOn;
    settings.setHoldoverOn(holdoverOn);
  });
  const bdcButton = overlayToggle('bdcOverlay', 'scope-view-bdc-toggle', bdcOverlayIcon, () => {
    bdcOn = !bdcOn;
    settings.setBdcOn(bdcOn);
  });
  const windButton = overlayToggle('windHolds', 'scope-view-wind-toggle', windHoldsIcon, () => {
    windOn = !windOn;
    settings.setWindOn(windOn);
  });
  const targetButton = overlayToggle('target', 'scope-view-target-toggle', scopeTargetIcon, () => {
    targetOn = !targetOn;
    settings.setTargetOn(targetOn);
    onHitProbabilityWanted();
  });
  const ellipsesButton = overlayToggle('ellipses', 'scope-view-ellipses-toggle', dispersionEllipsesIcon, () => {
    ellipsesOn = !ellipsesOn;
    settings.setEllipsesOn(ellipsesOn);
  });
  if (target) {
    corner.appendChild(ellipsesButton);
    corner.appendChild(targetButton);
  }
  const bdcWindValue = el('span', { class: 'scope-view-bdc-wind-value' });
  const cornerBottomLeft = el('div', { class: 'scope-view-corner-bottom-left' }, [
    bdcWindValue, el('div', { class: 'scope-view-overlay-row' }, [holdoverButton, bdcButton, windButton])
  ]);
  cornerBottomLeft.style.display = 'none';
  const square = el('div', { class: 'scope-view-frame' }, [svg, cornerLeft, corner, cornerBottomLeft, cornerBottomRight]);
  const sight = el('div', { class: 'scope-view-sight' }, [square]);

  const zoomValue = el('span', { class: 'scope-view-zoom-value' });
  function setZoom(z) {
    zoom = z;
    ring.setValue(z);
    if (optic) settings.setZoomFor(optic.scope.id, z);
    scheduleRender();
  }
  const ring = zoomRingSlider({
    orientation: 'vertical',
    label: t('rangeSolver.scopeView.zoomLabel'),
    onInput: setZoom
  });
  const ringBox = el('div', { class: 'scope-view-ring' }, [ring.node, zoomValue]);
  if (ringHidden) ringBox.style.display = 'none';

  // Pinch and wheel (see the module comment). What they zoom: its value,
  // its limits, how a candidate settles, how it is applied — or null.
  function gestureTarget() {
    if (!optic || ellipseView) return null;
    if (optic.range) return { value: zoom, range: optic.range, settle: (z) => settleZoom(optic.optics, z), apply: setZoom };
    if (!optic.reticleZoomFit || !reticleZoomOn) return null;
    return {
      value: reticleZoom, range: [RETICLE_ZOOM_MIN, RETICLE_ZOOM_MAX], settle: (z) => z,
      apply: (z) => { reticleZoom = z; rememberReticleZoom(); }
    };
  }
  // A pinch's steps multiply up an unsettled zoom, so the ring's SFP
  // calibration snap holds a slow pinch only within its band, never for
  // good. It restarts from the shown zoom whenever that was set some other
  // way. The wheel steps linearly from the shown zoom (wheelStepZoom).
  let gestureZoom = NaN;
  zoomGestures(square, {
    canZoom: () => !!gestureTarget(),
    onZoom: (factor) => {
      const target = gestureTarget();
      if (!target) return;
      if (target.settle(gestureZoom) !== target.value) gestureZoom = target.value;
      gestureZoom = Math.min(target.range[1], Math.max(target.range[0], gestureZoom * factor));
      const next = target.settle(gestureZoom);
      if (next !== target.value) target.apply(next);
    },
    onStep: (delta) => {
      const target = gestureTarget();
      if (!target) return;
      const next = wheelStepZoom(target.value, delta, target);
      if (next !== target.value) target.apply(next);
    }
  });

  const sfpNote = el('span', { class: 'scope-view-sfp-note' });
  // Icon-only, the mode's name as the tooltip and accessible name.
  const modeIcons = { hold: holdIcon, dialElevation: dialElevationIcon };
  const modeButtons = BUTTON_MODES.map((value) => {
    const name = t(`rangeSolver.scopeView.mode.${value}`);
    const button = el('button', {
      type: 'button', class: 'scope-view-segment', 'aria-pressed': 'false', 'data-mode': value, title: name, 'aria-label': name
    }, [modeIcons[value](20)]);
    button.addEventListener('click', () => {
      mode = mode === value ? 'dial' : value;
      settings.setAimMode(mode);
      renderModeButtons();
      scheduleRender();
    });
    return button;
  });
  const modeSwitch = el('div', { class: 'scope-view-segmented', role: 'group', 'aria-label': t('rangeSolver.scopeView.modeLabel') }, modeButtons);
  if (!aimMode) cornerLeft.appendChild(modeSwitch);
  const bar = el('div', { class: 'scope-view-bar' }, [sfpNote]);

  const main = el('div', { class: 'scope-view-main' }, [sight, ringBox]);
  const node = el('div', { class: 'scope-view' }, [main, bar]);

  const narrowQuery = fitBox ? null : mediaQuery(NARROW_QUERY);
  const portraitQuery = fitBox ? null : mediaQuery(PORTRAIT_QUERY);
  function setRingBelow(below) {
    main.classList.toggle('ring-below', below);
    ring.setOrientation(below ? 'horizontal' : 'vertical');
  }
  function applyRingLayout() {
    setRingBelow(ringBelow(ringPosition, narrowQuery, portraitQuery));
  }
  const mediaQueries = [narrowQuery, portraitQuery].filter((q) => q && typeof q.addEventListener === 'function');
  for (const q of mediaQueries) q.addEventListener('change', applyRingLayout);
  if (!fitBox) applyRingLayout();

  // fitBox: the reticle's side from the view's own box. The ring beside
  // takes RING_BESIDE_PX of width, below RING_BELOW_PX of height; the
  // corner controls overhang the square by CORNER_PX in all; the bar
  // (SFP note) takes its own height. Measured into px rather than left to
  // container units, which misbehave across the nested containers inside.
  const RING_BESIDE_PX = 68;
  const RING_BELOW_PX = 56;
  const CORNER_PX = 12;
  const MAX_SIDE_PX = 640;
  let boxObserver = null;
  function fitToBox() {
    if (typeof node.getBoundingClientRect !== 'function') return;
    const { width, height } = node.getBoundingClientRect();
    if (!width || !height) return;
    const barH = bar.getBoundingClientRect().height;
    const h = height - barH - (barH ? 10 : 0);
    const ringBesidePx = ringHidden ? 0 : RING_BESIDE_PX;
    const ringBelowPx = ringHidden ? 0 : RING_BELOW_PX;
    const beside = Math.min(width - CORNER_PX - ringBesidePx, h - CORNER_PX);
    const belowSide = Math.min(width - CORNER_PX, h - CORNER_PX - ringBelowPx);
    const below = ringPosition === 'below' || (ringPosition === 'auto' && belowSide > beside);
    const side = Math.max(80, Math.floor(Math.min(MAX_SIDE_PX, below ? belowSide : beside)));
    setRingBelow(below);
    sight.style.width = `${side}px`;
    ringBox.style.width = below ? `${side}px` : '';
    ringBox.style.height = below ? '' : `${side}px`;
  }
  if (fitBox) {
    node.classList.add('scope-view-fit');
    setRingBelow(ringPosition === 'below');
    if (typeof ResizeObserver !== 'undefined') {
      boxObserver = new ResizeObserver(() => fitToBox());
      boxObserver.observe(node);
    }
  }

  function renderModeButtons() {
    for (const button of modeButtons) {
      const on = button.getAttribute('data-mode') === mode;
      button.classList.toggle('active', on);
      button.setAttribute('aria-pressed', on ? 'true' : 'false');
    }
    modeSwitch.setAttribute('aria-label', `${t('rangeSolver.scopeView.modeLabel')}: ${t(`rangeSolver.scopeView.mode.${mode}`)}`);
  }

  // Drawing units per radian of reticle subtension at `z`.
  const scaleAt = (z) => FIT_RADIUS / sightPicture(optic.optics, z, null).radius;

  // The reticle is drawn once per optic, at the field of the lowest zoom
  // (the widest a FFP scope shows); a FFP zoom is then a scale of that
  // drawing about the centre, never a rebuild.
  function buildReticle() {
    clear(zoomGroup);
    for (const c of ILLUMINATION_COLOURS) svg.classList.remove(`illum-${c}`);
    if (!optic) return;
    const k = FIT_RADIUS / optic.buildRadius;
    const toScreen = (x, y) => [HALF + x * k, HALF + y * k];
    zoomGroup.appendChild(reticleElementLayer(optic.reticle, { toScreen, k, minStroke: MIN_STROKE }));
    const illumination = illuminationClass(optic.reticle);
    if (illumination) svg.classList.add(illumination);
  }

  // An upright cross at (cx, cy), haloed: [halo, cross].
  function crossNodes(cx, cy, half, stroke, halo, cls) {
    const d = `M${fmt(cx - half)} ${fmt(cy)}H${fmt(cx + half)}M${fmt(cx)} ${fmt(cy - half)}V${fmt(cy + half)}`;
    return [
      svgEl('path', { class: 'scope-view-stroke-halo', d, 'stroke-width': fmt(stroke + 2 * halo) }),
      svgEl('path', { class: cls, d, 'stroke-width': fmt(stroke) })
    ];
  }

  function markNodes(cx, cy) {
    const lead = (x2, y2, cls) => svgEl('line', { class: cls, x1: fmt(cx), y1: fmt(cy), x2: fmt(x2), y2: fmt(y2) });
    const nodes = [];
    // Leads to the vertical axis (horizontal line) and the horizontal axis
    // (vertical line), haloed, under the mark. Dial elevation's mark sits
    // on the horizontal axis: no line along it back to the centre.
    const toVerticalAxis = mode === 'hold' && Math.abs(cx - HALF) > MARK_RADIUS;
    for (const cls of ['scope-view-lead-halo', 'scope-view-lead']) {
      if (toVerticalAxis) nodes.push(lead(HALF, cy, cls));
      if (Math.abs(cy - HALF) > MARK_RADIUS) nodes.push(lead(cx, HALF, cls));
    }
    // The ring and its halo see-through as one, so the reticle and the
    // wind holds behind show; the centre's cross or dot stays opaque.
    nodes.push(svgEl('g', { class: 'scope-view-mark-circle' }, [
      svgEl('circle', { class: 'scope-view-mark-halo', cx: fmt(cx), cy: fmt(cy), r: fmt(MARK_RADIUS), 'stroke-width': fmt(MARK_STROKE + 2 * MARK_RING_HALO) }),
      svgEl('circle', { class: 'scope-view-mark-ring', cx: fmt(cx), cy: fmt(cy), r: fmt(MARK_RADIUS), 'stroke-width': fmt(MARK_STROKE) })
    ]));
    if (hashes) nodes.push(crossNodes(cx, cy, MARK_CROSS, MARK_CROSS_STROKE, 0, 'scope-view-mark-cross')[1]);
    else nodes.push(svgEl('circle', { class: 'scope-view-mark-dot', cx: fmt(cx), cy: fmt(cy), r: fmt(MARK_DOT) }));
    return nodes;
  }

  // `fieldRadius`: the field circle's radius on screen, magnified by zoom
  // to reticle; the arrow sits at whichever edge is nearer along its
  // direction, the circle's or the square's.
  function arrowNode(direction, fieldRadius) {
    const ux = Math.cos(direction);
    const uy = Math.sin(direction);
    const inset = Math.min(fieldRadius, HALF / Math.max(Math.abs(ux), Math.abs(uy))) - FIT_RADIUS;
    const tip = ARROW_TIP + inset;
    const base = ARROW_BASE + inset;
    const at = (d, side) => `${fmt(HALF + ux * d - uy * side)} ${fmt(HALF + uy * d + ux * side)}`;
    const d = `M${at(tip, 0)}L${at(base, ARROW_HALF_WIDTH)}L${at(base, -ARROW_HALF_WIDTH)}Z`;
    return [
      svgEl('path', { class: 'scope-view-arrow-halo', d, 'stroke-width': fmt(2 * HALO) }),
      svgEl('path', { class: 'scope-view-arrow-head', d })
    ];
  }

  // Whether the BDC range labels are offered (a reticle with BDC marks)
  // and on; whether the wind holds are offered (with either of the
  // holdover mark or the range labels on) and on; whether they go on the
  // aiming mark's level (the range labels off); and whether anything
  // drawn needs the caller's trajectory.
  const bdcAvailable = () => !!optic && optic.bdcLevels.length > 0;
  const wantsBdc = () => bdcAvailable() && bdcOn;
  const windAvailable = () => !!optic && (holdoverOn || wantsBdc());
  const wantsWind = () => windAvailable() && windOn;
  const wantsHoldoverWind = () => wantsWind() && holdoverOn && !wantsBdc();
  const wantsBdcTables = () => wantsBdc() || wantsHoldoverWind();
  // Whether a hit probability would be shown (the target on), and is.
  const wantsHitProbability = () => !!optic && targetOn;
  const hitProbabilityShown = () => wantsHitProbability() && !!hitProbability && !!shot;

  function renderToggle(button, on) {
    button.setAttribute('aria-pressed', on ? 'true' : 'false');
    button.classList.toggle('active', on);
  }

  function renderOverlayToggles() {
    targetButton.style.display = optic ? '' : 'none';
    renderToggle(targetButton, targetOn);
    ellipsesButton.style.display = hitProbabilityShown() ? '' : 'none';
    renderToggle(ellipsesButton, ellipsesOn);
    cornerBottomLeft.style.display = optic ? '' : 'none';
    // Zoom to ellipses draws only the wind holds of the overlays.
    holdoverButton.style.display = holdover && !ellipseView ? '' : 'none';
    renderToggle(holdoverButton, holdoverOn);
    bdcButton.style.display = bdcAvailable() && !ellipseView ? '' : 'none';
    renderToggle(bdcButton, wantsBdc());
    windButton.style.display = windAvailable() ? '' : 'none';
    windButton.disabled = !windAvailable();
    renderToggle(windButton, wantsWind());
    // The reference crosswind the larger wind holds stand for, in the
    // user's wind speed unit — once the trajectories are in.
    const reference = wantsWind() && bdcTables ? bdcTables.referenceSpeed : NaN;
    if (Number.isFinite(reference)) {
      const choice = displayChoice('windSpeed');
      const value = `${String(Number(toDisplayUnit('windSpeed', reference).toFixed(choice.decimals)))} ${choice.label}`;
      bdcWindValue.textContent = value;
      const label = t('rangeSolver.scopeView.bdcReferenceWind', { value });
      bdcWindValue.setAttribute('title', label);
      bdcWindValue.setAttribute('aria-label', label);
      bdcWindValue.style.display = '';
    } else {
      bdcWindValue.textContent = '';
      bdcWindValue.style.display = 'none';
    }
  }

  // The overlay's rows at `zoom`, drawn at `scale` drawing units per
  // radian of reticle subtension, their ranges as the BDC range display
  // setting has them. A dot's halo ring and the label's outline keep it
  // readable over the reticle's own lines; the labels go over every dot.
  // Below and Upwind: where the rows in view come closer than the labels
  // need, every label shrinks to fit the tightest of them, down to
  // BDC_LABEL_MIN_SCALE; past that, one that would still run into the
  // label above it is left out — zoom in (or zoom to reticle) to see it.
  // Upwind: the label beside the mark's hold on the side the wind comes
  // from (`shot.crosswindMs`, positive from the right; the right with
  // none), that side's wind holds left out. Callout: renderCallouts.
  // Zoom to ellipses: only the wind holds, on the aiming mark's level.
  function renderBdc(scale, fieldRadius) {
    if (!wantsBdcTables() || !bdcTables || !shot) return;
    const { optics } = optic;
    const dialed = mode === 'hold' ? 0 : shot.elevationRad;
    // Windage on the turret moves every hold across by it.
    const dialedWindage = mode === 'dial' ? shot.windageRad : 0;
    if (!Number.isFinite(dialed) || !Number.isFinite(dialedWindage)) return;
    const screenX = (x) => HALF + toReticleSubtension({ x: x + dialedWindage, y: 0 }, optics, zoom).x * scale;
    // The holds' halo is faint, so what's behind them shows: a wind
    // hold's (scope-view-bdc-wind-halo) more than a mark's own
    // (scope-view-bdc-mark-halo).
    const WIND_HALO = 'scope-view-bdc-wind-halo';
    const MARK_HALO = 'scope-view-bdc-mark-halo';
    const dot = (cx, cy, r, cls, haloCls) => [
      svgEl('circle', { class: `scope-view-bdc-halo ${haloCls}`, cx: fmt(cx), cy: fmt(cy), r: fmt(r), 'stroke-width': fmt(2 * BDC_HALO) }),
      svgEl('circle', { class: cls, cx: fmt(cx), cy: fmt(cy), r: fmt(r) })
    ];
    // A hash hangs from the mark's level, its top end on it; a cross
    // (the mark's own hold) is centred on it.
    const hash = (cx, cy, length, stroke) => {
      const d = `M${fmt(cx)} ${fmt(cy)}V${fmt(cy + length)}`;
      return [
        svgEl('path', { class: `scope-view-stroke-halo ${WIND_HALO}`, d, 'stroke-width': fmt(stroke + 2 * BDC_HALO) }),
        svgEl('path', { class: 'scope-view-bdc-hash', d, 'stroke-width': fmt(stroke) })
      ];
    };
    const windNodes = (x, cy, major) => (hashes
      ? hash(x, cy, major ? BDC_HASH_MAJOR : BDC_HASH, major ? BDC_HASH_MAJOR_STROKE : BDC_HASH_STROKE)
      : dot(x, cy, major ? BDC_WIND_DOT_MAJOR : BDC_WIND_DOT, 'scope-view-bdc-wind', WIND_HALO));
    const holdNodes = (cx, cy) => {
      if (!hashes) return dot(cx, cy, BDC_DOT, 'scope-view-bdc-dot', MARK_HALO);
      const [halo, cross] = crossNodes(cx, cy, BDC_CROSS, BDC_CROSS_STROKE, BDC_HALO, 'scope-view-bdc-cross');
      halo.classList.add(MARK_HALO);
      return [halo, cross];
    };
    const windsOf = (row) => (wantsWind() ? row.winds : []);
    if (!wantsBdc() || ellipseView) {
      // The wind holds on the aiming mark's level, round its hold with no
      // crosswind.
      if (!wantsWind()) return;
      const holds = windHolds({ still: bdcTables.still, referenceSpeed: bdcTables.referenceSpeed, rangeM: shot.rangeM });
      if (!holds) return;
      const cy = HALF + aimAngle(shot, mode).y / subtensionFactor(optics, zoom) * scale;
      if (!Number.isFinite(cy)) return;
      for (const wind of holds.winds) {
        for (const n of windNodes(screenX(wind.x), cy, wind.major)) bdcLayer.appendChild(n);
      }
      for (const n of holdNodes(screenX(holds.x), cy)) bdcLayer.appendChild(n);
      return;
    }
    const rows = bdcOverlay({
      levels: optic.bdcLevels, still: bdcTables.still, referenceSpeed: bdcTables.referenceSpeed,
      factor: subtensionFactor(optics, zoom), dialedElevationRad: dialed
    });
    const rangeText = (row) => String(Math.round(toDisplayUnit('distance', row.rangeM)));
    if (bdcDisplay === 'callout') {
      // Each row's holds as drawn, as boxes (their ink, not their white
      // halo): its mark's own first, then the wind holds.
      const holdBox = (x, cy, wind) => {
        if (hashes && wind) {
          const half = (wind.major ? BDC_HASH_MAJOR_STROKE : BDC_HASH_STROKE) / 2;
          return { x0: x - half, x1: x + half, y0: cy, y1: cy + (wind.major ? BDC_HASH_MAJOR : BDC_HASH) };
        }
        const r = hashes ? BDC_CROSS : !wind ? BDC_DOT : wind.major ? BDC_WIND_DOT_MAJOR : BDC_WIND_DOT;
        return { x0: x - r, x1: x + r, y0: cy - r, y1: cy + r };
      };
      const marks = rows.map((row) => {
        const cy = HALF + row.level * scale;
        const cx = screenX(row.x);
        for (const wind of windsOf(row)) {
          for (const n of windNodes(screenX(wind.x), cy, wind.major)) bdcLayer.appendChild(n);
        }
        for (const n of holdNodes(cx, cy)) bdcLayer.appendChild(n);
        return { row, cx, cy, holds: [holdBox(cx, cy, null), ...windsOf(row).map((wind) => holdBox(screenX(wind.x), cy, wind))] };
      });
      renderCallouts(marks, scale, fieldRadius, rangeText);
      return;
    }
    let tightest = Infinity;
    let above = null;
    for (const row of rows) {
      const cy = HALF + row.level * scale;
      if (cy < 0 || cy > SIZE) continue;
      if (above !== null) tightest = Math.min(tightest, cy - above);
      above = cy;
    }
    const labelSize = Math.min(BDC_LABEL_SIZE, Math.max(BDC_LABEL_SIZE * BDC_LABEL_MIN_SCALE, tightest / BDC_LABEL_PITCH));
    const holdRadius = hashes ? BDC_CROSS : BDC_DOT;
    const upwind = bdcDisplay === 'upwind';
    const labelSide = upwind && shot.crosswindMs < 0 ? -1 : 1;
    // Below: the baseline under the hold; Upwind: the figures centred on
    // the mark's level.
    const labelDrop = upwind ? (CAP_HEIGHT * labelSize) / 2 : holdRadius + 4 + labelSize * 0.75;
    const labels = [];
    let lastBaseline = -Infinity;
    for (const row of rows) {
      const cy = HALF + row.level * scale;
      const cx = screenX(row.x);
      for (const wind of windsOf(row)) {
        const x = screenX(wind.x);
        if (upwind && Math.sign(x - cx) === labelSide) continue;
        for (const n of windNodes(x, cy, wind.major)) bdcLayer.appendChild(n);
      }
      for (const n of holdNodes(cx, cy)) bdcLayer.appendChild(n);
      const baseline = cy + labelDrop;
      if (baseline - lastBaseline < labelSize * BDC_LABEL_PITCH) continue;
      lastBaseline = baseline;
      labels.push(svgEl('text', {
        class: 'scope-view-bdc-label',
        x: fmt(upwind ? cx + labelSide * (holdRadius + BDC_HALO + BDC_UPWIND_GAP) : cx),
        y: fmt(baseline), 'font-size': fmt(labelSize), 'stroke-width': fmt(labelSize * BDC_LABEL_OUTLINE),
        'text-anchor': upwind ? (labelSide > 0 ? 'start' : 'end') : 'middle'
      }, [document.createTextNode(rangeText(row))]));
    }
    for (const n of labels) bdcLayer.appendChild(n);
  }

  // The Callout display (bdc-callouts.js): only the marks in view get a
  // number. Its leaders and numbers look the same wherever they run, on
  // the glass, the rim or the pane: haloed, outlined. The halos go first,
  // under every leader.
  function renderCallouts(marks, scale, fieldRadius, text) {
    const inView = marks.filter(({ cx, cy }) => Math.hypot(cx - HALF, cy - HALF) <= fieldRadius && cy >= 0 && cy <= SIZE && cx >= 0 && cx <= SIZE);
    // The corners' controls that are shown, in drawing units at the
    // square's size on screen: as laid out, or at their largest where
    // nothing is.
    const squareRect = typeof svg.getBoundingClientRect === 'function' ? svg.getBoundingClientRect() : null;
    const measured = !!squareRect?.width;
    const unitsPerPx = SIZE / (measured ? squareRect.width : FALLBACK_SQUARE_PX);
    const zone = (node, fallback, right, bottom) => {
      if (node.style.display === 'none') return null;
      let width = fallback.width, height = fallback.height;
      if (measured) {
        const box = node.getBoundingClientRect();
        if (!box.width || !box.height) return null;
        width = right ? squareRect.right - box.left : box.right - squareRect.left;
        height = bottom ? squareRect.bottom - box.top : box.bottom - squareRect.top;
      }
      const w = width * unitsPerPx, h = height * unitsPerPx;
      return { x0: right ? SIZE - w : 0, x1: right ? SIZE : w, y0: bottom ? SIZE - h : 0, y1: bottom ? SIZE : h };
    };
    const zones = [
      zone(cornerLeft, BDC_CONTROL_ZONES_PX.topLeft, false, false), zone(corner, BDC_CONTROL_ZONES_PX.topRight, true, false),
      zone(cornerBottomLeft, BDC_CONTROL_ZONES_PX.bottomLeft, false, true), zone(cornerBottomRight, BDC_CONTROL_ZONES_PX.bottomRight, true, true)
    ].filter(Boolean);
    const { labelSize, numbers, leaders } = calloutLayout({ marks: inView, size: SIZE, unit: scale, zones, text });
    for (const points of leaders) {
      if (!points) continue;
      const d = points.map((p, i) => `${i ? 'L' : 'M'}${fmt(p.x)} ${fmt(p.y)}`).join('');
      calloutLayer.insertBefore(svgEl('path', { class: 'scope-view-stroke-halo', d, 'stroke-width': fmt(LEADER_STROKE + 2 * BDC_LEADER_HALO) }), calloutLayer.firstChild);
      calloutLayer.appendChild(svgEl('path', { class: 'scope-view-bdc-leader', d, 'stroke-width': fmt(LEADER_STROKE) }));
    }
    for (const { row, x, cy } of numbers) {
      calloutLayer.appendChild(svgEl('text', {
        class: 'scope-view-bdc-label', x: fmt(x), y: fmt(cy + (CAP_HEIGHT * labelSize) / 2), 'font-size': fmt(labelSize),
        'stroke-width': fmt(labelSize * BDC_LABEL_OUTLINE), 'text-anchor': 'middle'
      }, [document.createTextNode(text(row))]));
    }
  }

  // Where the target's point of aim (the aiming point) is drawn, (ax, ay),
  // and `unit` drawing units per metre at the target's range, with `k`
  // drawing units per radian of reticle subtension, before any
  // magnification of the field — or null without a solved shot.
  function targetPlacement(k) {
    const size = shot ? linearToAngleAtRange(1, shot.rangeM) : NaN;
    const angle = shot ? aimAngle(shot, mode) : null;
    if (!(size > 0) || !Number.isFinite(angle.x) || !Number.isFinite(angle.y)) return null;
    const unit = toReticleSubtension({ x: size, y: 0 }, optic.optics, zoom).x * k;
    const point = toReticleSubtension(angle, optic.optics, zoom);
    const placement = { ax: HALF + point.x * k, ay: HALF + point.y * k, unit };
    return Object.values(placement).every(Number.isFinite) ? placement : null;
  }

  // The target (see setTarget). Zoom to reticle and zoom to ellipses
  // magnify it with the rest of the field.
  function renderTarget(placement) {
    const shown = targetOn && targetNode && !!placement;
    targetLayer.style.display = shown ? '' : 'none';
    if (!shown) return;
    const { ax, ay, unit } = placement;
    const x = fmt(ax - targetArtwork.aimXM * unit);
    const y = fmt(ay - targetArtwork.aimYM * unit);
    const width = fmt(targetArtwork.widthM * unit);
    const height = fmt(targetArtwork.heightM * unit);
    setAttrs(targetNode, targetArtwork.round ? { x, y, width, height, rx: fmt((targetArtwork.widthM * unit) / 2) } : { x, y, width, height });
  }

  // Zoom to ellipses' framing (ellipse-framing.js): the box holding the
  // target and both ellipses, its centre (cx, cy) brought to the square's
  // centre and its larger side magnified (m) to ELLIPSE_VIEW_FILL of the
  // square. Null when it is off or can't be framed.
  function ellipseFraming(placement) {
    if (!ellipsesOn || !hitProbabilityShown() || !placement) return null;
    const { ax, ay, unit } = placement;
    const box = ellipseFrameBox(targetNode ? targetArtwork : null, dispersionEllipses(hitProbability));
    if (!box) return null;
    const side = Math.max(box.x1 - box.x0, box.y1 - box.y0) * unit;
    const m = (ELLIPSE_VIEW_FILL * SIZE) / side;
    const framing = { m, cx: ax + ((box.x0 + box.x1) / 2) * unit, cy: ay + ((box.y0 + box.y1) / 2) * unit };
    return side > 0 && Object.values(framing).every(Number.isFinite) ? framing : null;
  }

  // The ellipses, in zoom to ellipses only, dashed; their strokes keep
  // their size on screen whatever the magnification.
  function renderEllipses(placement) {
    clear(ellipseLayer);
    if (!ellipseView) return;
    const { ax, ay, unit } = placement;
    const width = ELLIPSE_STROKE / ellipseView.m;
    const dash = ELLIPSE_DASH.map((d) => fmt(d / ellipseView.m)).join(' ');
    for (const { kind, rxM, ryM, colour } of dispersionEllipses(hitProbability)) {
      ellipseLayer.appendChild(svgEl('ellipse', {
        class: `scope-view-ellipse scope-view-ellipse-${kind}`, cx: fmt(ax), cy: fmt(ay), rx: fmt(rxM * unit), ry: fmt(ryM * unit),
        fill: 'none', stroke: colour, 'stroke-width': fmt(width), 'stroke-dasharray': dash
      }));
    }
  }

  // The hit probability over the reticle, and in the view's accessible name.
  function renderHitProbability() {
    if (!hitProbabilityShown()) {
      hitProbabilityText.style.display = 'none';
      hitProbabilityText.textContent = '';
      return;
    }
    const percent = (fraction) => String(Math.round(fractionToPercent(fraction)));
    const first = percent(hitProbability.firstShot);
    const corrected = percent(hitProbability.correctedShot);
    hitProbabilityText.textContent = `${first}/${corrected} %`;
    hitProbabilityText.style.display = '';
    svg.setAttribute('aria-label', `${svg.getAttribute('aria-label')} — ${t('rangeSolver.scopeView.hitProbabilityLabel', { first, corrected })}`);
  }

  const scaleTransform = (s) => (Math.abs(s - 1) < 1e-9
    ? '' : `translate(${HALF} ${HALF}) scale(${s.toPrecision(6)}) translate(${-HALF} ${-HALF})`);

  // Zoom to reticle's control and label, and the magnification it adds
  // (1 while off or not offered).
  function renderReticleZoom() {
    const available = !!optic?.reticleZoomFit && !ellipseView;
    const on = available && reticleZoomOn;
    const factor = on ? reticleZoom : 1;
    cornerBottomRight.style.display = available ? '' : 'none';
    reticleZoomButton.setAttribute('aria-pressed', on ? 'true' : 'false');
    reticleZoomButton.classList.toggle('active', on);
    reticleZoomSteps.style.display = on ? '' : 'none';
    reticleZoomOut.disabled = !(factor > RETICLE_ZOOM_MIN);
    reticleZoomIn.disabled = !(factor < RETICLE_ZOOM_MAX);
    svg.classList.toggle('reticle-zoomed', on);
    if (ellipseView) {
      // The field panned and magnified; the overlays at their own size,
      // moved the same way (renderBdc draws them magnified about the
      // centre, this group's translation does the rest). The picture is
      // no longer bounded by the field of view: glass over the whole
      // square, no rim, nothing clipped but by the square — the aiming
      // point (and so the target) often lies outside the field at a long
      // range held on the reticle.
      const { m, cx, cy } = ellipseView;
      const shiftX = m * (HALF - cx);
      const shiftY = m * (HALF - cy);
      fieldGroup.setAttribute('transform', `translate(${fmt(HALF)} ${fmt(HALF)}) scale(${m.toPrecision(6)}) translate(${fmt(-cx)} ${fmt(-cy)})`);
      bdcLayer.setAttribute('transform', `translate(${fmt(shiftX)} ${fmt(shiftY)})`);
      // The square's farthest corner from the field's centre, in the field's units.
      const reach = Math.max(...[0, SIZE].flatMap((x) => [0, SIZE].map((y) => Math.hypot(cx + (x - HALF) / m - HALF, cy + (y - HALF) / m - HALF))));
      for (const circle of [glassCircle, fieldClipCircle]) circle.setAttribute('r', fmt(reach * 1.01));
      rimCircle.style.display = 'none';
      markClipCircle.setAttribute('cx', fmt(HALF));
      markClipCircle.setAttribute('cy', fmt(HALF));
      markClipCircle.setAttribute('r', fmt(SIZE));
      return m;
    }
    for (const circle of [glassCircle, fieldClipCircle]) circle.setAttribute('r', fmt(FIT_RADIUS));
    rimCircle.style.display = '';
    fieldGroup.setAttribute('transform', scaleTransform(factor));
    bdcLayer.setAttribute('transform', '');
    markClipCircle.setAttribute('cx', fmt(HALF));
    markClipCircle.setAttribute('cy', fmt(HALF));
    markClipCircle.setAttribute('r', fmt(FIT_RADIUS * factor));
    if (on) {
      const values = { nominal: zoomLabel(optic.optics.zoomMax), extra: zoomLabel(factor) };
      reticleZoomValue.textContent = t('rangeSolver.scopeView.reticleZoomValue', values);
      reticleZoomValue.setAttribute('aria-label', t('rangeSolver.scopeView.reticleZoomValueLabel', values));
      reticleZoomValue.style.display = '';
    } else {
      reticleZoomValue.textContent = '';
      reticleZoomValue.style.display = 'none';
    }
    return factor;
  }

  function render() {
    clear(markLayer);
    clear(bdcLayer);
    clear(calloutLayer);
    clear(arrowLayer);
    const placement = optic ? targetPlacement(scaleAt(zoom)) : null;
    ellipseView = ellipseFraming(placement);
    renderOverlayToggles();
    svg.setAttribute('aria-label', t('rangeSolver.scopeView.canvasLabel'));
    const magnification = renderReticleZoom();
    // Zoom to ellipses freezes the scope's zoom, and the picture's
    // magnification is no longer the ring's: no readout of it.
    ring.setDisabled(!!ellipseView);
    zoomValue.style.visibility = ellipseView ? 'hidden' : '';
    zoomLabelText.style.display = ringHidden && optic?.range && !ellipseView ? '' : 'none';
    if (!optic) {
      zoomGroup.setAttribute('transform', '');
      targetLayer.style.display = 'none';
      clear(ellipseLayer);
      hitProbabilityText.style.display = 'none';
      zoomValue.textContent = '';
      zoomLabelText.textContent = '';
      sfpNote.textContent = '';
      return;
    }
    const { optics } = optic;
    const k = scaleAt(zoom);
    zoomGroup.setAttribute('transform', scaleTransform(k * optic.buildRadius / FIT_RADIUS));

    zoomValue.textContent = zoomLabel(zoom);
    zoomLabelText.textContent = zoomLabel(zoom);
    const factor = subtensionFactor(optics, zoom);
    sfpNote.textContent = Math.abs(factor - 1) > 1e-6
      ? t('rangeSolver.scopeView.sfpScale', { factor: String(Number(factor.toFixed(2))) })
      : '';

    renderTarget(placement);
    renderEllipses(placement);
    renderHitProbability();
    renderBdc(k * magnification, FIT_RADIUS * magnification);
    if (!shot || !holdoverOn || ellipseView) return;
    const angle = aimAngle(shot, mode);
    if (!Number.isFinite(angle.x) || !Number.isFinite(angle.y)) return;
    // Inside: clear of the (magnified) rim and of the square's edges by
    // the mark's radius.
    const picture = sightPicture(optics, zoom, angle);
    const fieldRadius = FIT_RADIUS * magnification;
    const dx = picture.point.x * k * magnification;
    const dy = picture.point.y * k * magnification;
    const room = HALF - MARK_RADIUS;
    const inside = Math.hypot(dx, dy) <= fieldRadius - MARK_RADIUS && Math.abs(dx) <= room && Math.abs(dy) <= room;
    if (inside) {
      for (const n of markNodes(HALF + dx, HALF + dy)) markLayer.appendChild(n);
    } else {
      for (const n of arrowNode(picture.direction, fieldRadius)) arrowLayer.appendChild(n);
      svg.setAttribute('aria-label', `${svg.getAttribute('aria-label')} — ${t('rangeSolver.scopeView.offField')}`);
    }
  }

  // Coalesced to one frame: a zoom drag fires faster than it needs
  // drawing. Without requestAnimationFrame, drawn at once.
  let frame = null;
  function scheduleRender() {
    if (typeof requestAnimationFrame !== 'function') { render(); return; }
    if (frame !== null) return;
    frame = requestAnimationFrame(() => {
      frame = null;
      render();
    });
  }

  function setOptic(next) {
    if (!next) {
      optic = null;
      buildReticle();
      ring.setRing(null, null, null, NaN);
      render();
      return;
    }
    if (optic && optic.scope === next.scope && optic.reticle === next.reticle) return;
    const optics = scopeOptics(next.scope);
    const range = ringRange(optics);
    const buildZoom = range ? range[0] : optics.zoomMax;
    const buildRadius = sightPicture(optics, buildZoom, null).radius;
    optic = {
      scope: next.scope, reticle: next.reticle, optics, range, buildRadius,
      reticleZoomFit: optics.type === 'fixed'
        ? reticleZoomFit(reticleZoomExtent(next.reticle.elements, buildRadius), buildRadius)
        : null,
      bdcLevels: bdcLevels(next.reticle.elements)
    };
    node.style.setProperty('--scope-mark', reticleOverlayHex(overlayColor, next.reticle.illumination));
    const rememberedReticleZoom = settings.reticleZoomFor(next.scope.id);
    reticleZoomOn = rememberedReticleZoom?.on === true;
    reticleZoom = Number.isFinite(rememberedReticleZoom?.zoom) ? rememberedReticleZoom.zoom : NaN;
    const remembered = settings.zoomFor(next.scope.id);
    zoom = settleZoom(optics, Number.isFinite(remembered) ? remembered : initialZoom(optics));
    buildReticle();
    ring.setRing(optics, range, (z) => settleZoom(optics, z), zoom);
    ringBox.style.display = range && !ringHidden ? '' : 'none';
    render();
  }

  function setShot(next) {
    shot = next;
    scheduleRender();
  }

  function setHitProbability(next) {
    hitProbability = next;
    scheduleRender();
  }

  function setTarget(artwork) {
    targetArtwork = artwork;
    clear(targetLayer);
    targetNode = artwork && (artwork.href
      ? svgEl('image', { href: artwork.href, preserveAspectRatio: 'none' })
      : svgEl('rect', {}));
    if (targetNode) targetLayer.appendChild(targetNode);
    scheduleRender();
  }

  // The hold table the BDC overlay reads and its reference crosswind
  // (bdc-trajectories.js), or null.
  function setBdcTables(next) {
    bdcTables = next;
    scheduleRender();
  }

  // The picture as shown, for print (the Printable card's PDF): the same
  // drawing with every colour written out, since a PDF renderer reads no
  // stylesheet — the reticle in `reticleInk`, the overlay (holds, leaders,
  // range numbers) in `overlayInk`, halos white, no pane round the field.
  // Strokes the screen draws at a fixed screen width get a fixed drawing
  // width instead. Text is written at PRINT_TEXT_SCALE times its size under
  // the inverse scale, so its font size is ample for the PDF renderer to
  // measure (tools/pdf-templates/README.md), and in `fontFamily`, bold.
  // Returns { content, viewBox } for a fit-mode slot, or null without an
  // optic.
  function exportPrintSvg({ reticleInk, overlayInk, fontFamily, idPrefix = 'scope-print' } = {}) {
    if (!optic) return null;
    if (frame !== null && typeof cancelAnimationFrame === 'function') { cancelAnimationFrame(frame); frame = null; }
    render();
    const clone = svg.cloneNode(true);
    const ids = new Map();
    for (const node of clone.querySelectorAll('[id]')) {
      const id = `${idPrefix}-${node.getAttribute('id')}`;
      ids.set(node.getAttribute('id'), id);
      node.setAttribute('id', id);
    }
    for (const node of clone.querySelectorAll('[clip-path]')) {
      const ref = /^url\(#(.+)\)$/.exec(node.getAttribute('clip-path'));
      if (ref && ids.has(ref[1])) node.setAttribute('clip-path', `url(#${ids.get(ref[1])})`);
    }
    printStyle(clone, 1, { reticleInk, overlayInk, fontFamily });
    const content = [...clone.childNodes].map((n) => (n.nodeType === 1 ? n.outerHTML : '')).join('');
    return { content, viewBox: [0, 0, SIZE, SIZE] };
  }

  renderModeButtons();

  return {
    node,
    setOptic,
    setShot,
    setTarget,
    setHitProbability,
    wantsHitProbability,
    setBdcTables,
    wantsBdcTables,
    getZoom: () => zoom,
    getMode: () => mode,
    getReticleZoom: () => (optic?.reticleZoomFit && reticleZoomOn ? reticleZoom : 1),
    exportPrintSvg,
    dispose: () => {
      for (const q of mediaQueries) q.removeEventListener('change', applyRingLayout);
      boxObserver?.disconnect();
      ring.dispose();
      if (frame !== null && typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
    }
  };
}
