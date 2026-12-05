// The Fire! pane's hit probability element: on one line, the target with
// its two 95% dispersion ellipses (ellipse-framing.js), framed as the scope
// view's zoom to ellipses frames them but without the reticle, under a
// grey grid in the rifle's click unit (thick every whole mrad or MOA, thin
// every half, centred on the point of aim); then the first shot's hit
// probability and the spotter-corrected second shot's, each labelled.
// The numbers are range-solver-hit-probability.js's, as the scope view
// shows them.
//
// setTarget(artwork | null) — scope-target.js's shape. setResult({ result,
// rangeM, clickUnit } | null) — the hit probability, the target's range
// and the click unit ('mrad' or 'arcmin'); null shows "—".
import { el, clear } from '../../dom.js';
import { svgEl } from '../../svg.js';
import { t } from '../../i18n.js';
import { fmt } from '../../reticle/render.js';
import { angleToLinearAtRange, mradToRad, moaToRad, fractionToPercent } from '../../quantity.js';
import { ELLIPSE_VIEW_FILL, dispersionEllipses, ellipseFrameBox } from './ellipse-framing.js';

const SIZE = 1000;
const HALF = SIZE / 2;
// Grid lines closer than this on screen are left out (half lines first).
const GRID_MIN_GAP_PX = 5;
// The view's side on screen when it can't be measured (tests): its floor
// in the Fire! pane's layout.
const FALLBACK_VIEW_PX = 112;

// Half a click unit, and how the grid's key names the unit.
const HALF_UNIT_RAD = { mrad: mradToRad(0.5), arcmin: moaToRad(0.5) };
const UNIT_LABEL = { mrad: 'mrad', arcmin: 'MOA' };

export function hitProbabilityPanel() {
  let artwork = null;
  let state = null; // { result, rangeM, clickUnit }

  const targetLayer = svgEl('g', { class: 'fire-hp-target' });
  const gridLayer = svgEl('g', { class: 'fire-hp-grid' });
  const ellipseLayer = svgEl('g', { class: 'fire-hp-ellipses' });
  const svg = svgEl('svg', {
    viewBox: `0 0 ${SIZE} ${SIZE}`, class: 'fire-hp-svg', role: 'img', preserveAspectRatio: 'xMidYMid meet'
  }, [svgEl('rect', { class: 'fire-hp-ground', x: '0', y: '0', width: String(SIZE), height: String(SIZE) }), targetLayer, gridLayer, ellipseLayer]);
  const gridKey = el('span', { class: 'fire-hp-grid-key' });
  const view = el('div', { class: 'fire-hp-view' }, [svg, gridKey]);

  const stat = (cls, labelKey) => {
    const value = el('div', { class: 'fire-hp-value', text: '—' });
    const node = el('div', { class: `fire-hp-stat ${cls}` }, [value, el('div', { class: 'fire-hp-label', i18n: labelKey })]);
    return { node, value };
  };
  const first = stat('fire-hp-first', 'rangeSolver.hitProbability.firstShot');
  const corrected = stat('fire-hp-corrected', 'rangeSolver.hitProbability.correctedShot');
  const node = el('div', { class: 'fire-hit-probability' }, [view, el('div', { class: 'fire-hp-stats' }, [first.node, corrected.node])]);

  // Drawing units per screen pixel, measured where it can be.
  function unitsPerPx() {
    const width = typeof svg.getBoundingClientRect === 'function' ? svg.getBoundingClientRect().width : 0;
    return SIZE / (width > 0 ? width : FALLBACK_VIEW_PX);
  }

  function clearView() {
    for (const layer of [targetLayer, gridLayer, ellipseLayer]) clear(layer);
  }

  function render() {
    clearView();
    const result = state?.result;
    const percent = (fraction) => `${Math.round(fractionToPercent(fraction))} %`;
    first.value.textContent = result ? percent(result.firstShot) : '—';
    corrected.value.textContent = result ? percent(result.correctedShot) : '—';
    gridKey.textContent = '';
    svg.setAttribute('aria-label', t('rangeSolver.hitProbability.viewLabel'));
    if (!result) return;
    const ellipses = dispersionEllipses(result);
    const box = ellipseFrameBox(artwork, ellipses);
    if (!box) return;
    // Drawing units per metre, and the box's centre on the view's centre.
    const scale = (ELLIPSE_VIEW_FILL * SIZE) / Math.max(box.x1 - box.x0, box.y1 - box.y0);
    const centreX = (box.x0 + box.x1) / 2;
    const centreY = (box.y0 + box.y1) / 2;
    const toX = (xM) => HALF + (xM - centreX) * scale;
    const toY = (yM) => HALF + (yM - centreY) * scale;
    if (!(scale > 0) || !Number.isFinite(scale)) return;

    if (artwork) {
      const x = fmt(toX(-artwork.aimXM));
      const y = fmt(toY(-artwork.aimYM));
      const width = fmt(artwork.widthM * scale);
      const height = fmt(artwork.heightM * scale);
      targetLayer.appendChild(artwork.href
        ? svgEl('image', { href: artwork.href, preserveAspectRatio: 'none', x, y, width, height })
        : svgEl('rect', artwork.round ? { x, y, width, height, rx: fmt((artwork.widthM * scale) / 2) } : { x, y, width, height }));
    }

    renderGrid(toX, toY, scale);

    for (const { kind, rxM, ryM, colour } of ellipses) {
      ellipseLayer.appendChild(svgEl('ellipse', {
        class: `fire-hp-ellipse fire-hp-ellipse-${kind}`, cx: fmt(toX(0)), cy: fmt(toY(0)),
        rx: fmt(rxM * scale), ry: fmt(ryM * scale), stroke: colour
      }));
    }
  }

  // Lines every half click unit from the point of aim across the whole
  // view, every other one (the whole units, those through the point of aim
  // among them) thick. Half lines too close together on screen are left
  // out, then whole lines, but never the two through the point of aim.
  function renderGrid(toX, toY, scale) {
    const { rangeM, clickUnit } = state;
    const halfRad = HALF_UNIT_RAD[clickUnit];
    if (!halfRad || !(rangeM > 0)) return;
    const halfM = angleToLinearAtRange(halfRad, rangeM);
    const halfGap = halfM * scale; // drawing units
    if (!(halfGap > 0)) return;
    const minGap = GRID_MIN_GAP_PX * unitsPerPx();
    const showHalf = halfGap >= minGap;
    const showWhole = 2 * halfGap >= minGap;
    // The key names what a thick square is, while there are thick squares.
    gridKey.textContent = showWhole ? UNIT_LABEL[clickUnit] : '';
    const line = (whole, attrs) => gridLayer.appendChild(svgEl('line', { class: `fire-hp-grid-line ${whole ? 'whole' : 'half'}`, ...attrs }));
    const axis = (toScreen, horizontal) => {
      // The half-unit steps from the point of aim that fall inside the view.
      const lo = Math.ceil((0 - toScreen(0)) / halfGap);
      const hi = Math.floor((SIZE - toScreen(0)) / halfGap);
      for (let i = lo; i <= hi; i += 1) {
        const whole = i % 2 === 0;
        if (whole ? !(showWhole || i === 0) : !showHalf) continue;
        const p = fmt(toScreen(0) + i * halfGap);
        line(whole, horizontal ? { x1: '0', x2: String(SIZE), y1: p, y2: p } : { x1: p, x2: p, y1: '0', y2: String(SIZE) });
      }
    };
    axis(toX, false);
    axis(toY, true);
  }

  // A resize changes how many grid lines fit apart.
  let resizeObserver = null;
  if (typeof ResizeObserver !== 'undefined') {
    let lastWidth = 0;
    resizeObserver = new ResizeObserver(() => {
      const width = svg.getBoundingClientRect().width;
      if (Math.abs(width - lastWidth) < 1) return;
      lastWidth = width;
      render();
    });
    resizeObserver.observe(svg);
  }

  render();

  return {
    node,
    setTarget(next) {
      artwork = next;
      render();
    },
    setResult(next) {
      state = next && next.result ? next : null;
      render();
    },
    dispose: () => resizeObserver?.disconnect()
  };
}
