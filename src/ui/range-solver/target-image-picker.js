// The Fire! pane's inline target picker: the active location's photo
// with a pin per placed target (and a chip per unplaced one) — tap one to
// select that target. An always-visible sibling of location-placement-
// view.js's full-screen select mode, sharing its pin glyphs and classes
// (target-pin-glyphs.js) and the same photoViewport() pan/zoom engine.
//
// The pane only shows this for a location with targets and a photo, so
// there is no empty state here.
import { el, clear } from '../../dom.js';
import { t } from '../../i18n.js';
import { photoViewport } from '../locations/photo-viewport.js';
import { createTargetLabelVisibility } from '../locations/target-label-visibility.js';
import { crosshairGlyph, placedDot } from '../locations/target-pin-glyphs.js';
import { formatTargetSummary } from '../locations/target-summary.js';
import { zoomInIcon, zoomOutIcon } from '../nav-icons.js';

function positionAt(node, coords) {
  node.style.left = `${(coords.x * 100).toFixed(3)}%`;
  node.style.top = `${(coords.y * 100).toFixed(3)}%`;
}

// Same label shape as location-placement-view.js's select-mode pins —
// range (and angle unless omitted), name first when the target has one.
function pinLabelParts(target, omitAngle) {
  const summary = formatTargetSummary(target.rangeM, target.losAngleRad, { roundRange: true, omitAngle });
  return target.name ? [el('strong', { text: target.name }), ` ${summary}`] : [summary];
}

// Zoom buttons for a mouse or trackpad, which have no pinch — unlike the
// full-screen picker, this inline one has no nav bar to hold them.
function pickerZoomControls(viewport) {
  const inBtn = el('button', {
    type: 'button', class: 'icon-button range-card-zoom-btn', 'aria-label': t('rangeSolverLocations.zoomInButton')
  }, [zoomInIcon(18)]);
  const outBtn = el('button', {
    type: 'button', class: 'icon-button range-card-zoom-btn', 'aria-label': t('rangeSolverLocations.zoomOutButton')
  }, [zoomOutIcon(18)]);
  inBtn.addEventListener('click', () => viewport.zoomIn());
  outBtn.addEventListener('click', () => viewport.zoomOut());
  return el('div', { class: 'range-card-zoom-controls' }, [inBtn, outBtn]);
}

export function targetImagePicker({ onSelectTarget }) {
  let latestActiveId = null;
  let hasRenderedOnce = false;
  // The viewport (a fresh <img>, fresh pan/zoom) is rebuilt only when the
  // location or its photo changes — not on every refresh(), which runs on
  // every wind or atmosphere change and would reset the user's pan/zoom.
  // The cache restores a location's last pan/zoom when it comes back.
  let lastLocationKey;
  let viewportInstance = null;
  let viewportLocationId = null;
  const viewportCache = new Map();
  const labelVisibility = createTargetLabelVisibility();
  const node = el('div', { class: 'range-card-picker-host fire-target-picker' });

  // Puts `child` at position `index` of `parent` — touching the DOM only
  // when it is not already there, so an element that keeps its place is
  // never detached.
  function placeAt(parent, child, index) {
    const current = parent.childNodes[index];
    if (current === child) return;
    if (child.parentNode) child.parentNode.removeChild(child);
    if (current) parent.insertBefore(child, current);
    else parent.appendChild(child);
  }

  function detach(child) {
    if (child.parentNode) child.parentNode.removeChild(child);
  }

  function appendParts(parent, parts) {
    for (const part of parts) parent.appendChild(typeof part === 'string' ? document.createTextNode(part) : part);
  }

  // Pins and chips are kept and updated in place across renders (keyed by
  // target id) rather than rebuilt: refresh() runs on every recompute,
  // including the one a focused range/LoS field fires as it blurs — on the
  // very tap that blurs it, between that tap's pointerdown and its click.
  // A rebuilt pin would be a new node by then, and the browser drops a
  // click whose pointerdown landed on a node that has since left the page.
  // Each part is only replaced when what it shows changes.
  let pinEntries = new Map(); // target id -> { pin, glyphActive, label, labelKey, handler }
  let chipEntries = new Map(); // target id -> { chip, labelKey }
  let stack = null;

  function resetMarkers() {
    pinEntries = new Map();
    chipEntries = new Map();
    stack = null;
  }

  function labelKeyOf(target, omitAngle) {
    return `${target.name || ''}\u0000${formatTargetSummary(target.rangeM, target.losAngleRad, { roundRange: true, omitAngle })}`;
  }

  function renderPins(location, omitAngle) {
    if (!viewportInstance) return;
    const layer = viewportInstance.markersLayer;
    labelVisibility.beginRender();

    const placed = location.targets.filter((target) => target.coords);
    const nextPins = new Map();
    placed.forEach((target, index) => {
      const active = target.id === latestActiveId;
      let entry = pinEntries.get(target.id);
      if (!entry) {
        const pin = el('button', { type: 'button', class: 'target-photo-overlay-pin' });
        entry = { pin, glyphActive: null, label: el('span', { class: 'target-photo-overlay-pin-label' }), labelKey: null, handler: null };
        pin.appendChild(entry.label);
        const pinEntry = entry;
        pin.addEventListener('click', () => pinEntry.handler && pinEntry.handler());
      }
      if (entry.glyphActive !== active) {
        const glyph = active
          ? el('span', { class: 'target-photo-overlay-pin-crosshair' }, [crosshairGlyph(22)])
          : placedDot();
        if (entry.glyphActive !== null) entry.pin.removeChild(entry.pin.firstChild);
        entry.pin.insertBefore(glyph, entry.label);
        entry.glyphActive = active;
      }
      const labelKey = labelKeyOf(target, omitAngle);
      if (entry.labelKey !== labelKey) {
        clear(entry.label);
        appendParts(entry.label, pinLabelParts(target, omitAngle));
        entry.labelKey = labelKey;
      }
      entry.pin.classList.toggle('range-card-pin--active', active);
      positionAt(entry.pin, target.coords);
      entry.handler = labelVisibility.bindPin(target.id, entry.label, () => onSelectTarget(target.id));
      placeAt(layer, entry.pin, index);
      nextPins.set(target.id, entry);
    });
    for (const [id, entry] of pinEntries) if (!nextPins.has(id)) detach(entry.pin);
    pinEntries = nextPins;

    const unplaced = location.targets.filter((target) => !target.coords);
    if (!unplaced.length) {
      if (stack) detach(stack);
      stack = null;
      chipEntries = new Map();
      return;
    }
    if (!stack) stack = el('div', { class: 'target-photo-overlay-stack' });
    placeAt(layer, stack, placed.length);
    const nextChips = new Map();
    unplaced.forEach((target, index) => {
      let entry = chipEntries.get(target.id);
      if (!entry) {
        const chip = el('button', { type: 'button', class: 'target-photo-overlay-chip' });
        const targetId = target.id;
        chip.addEventListener('click', () => onSelectTarget(targetId));
        entry = { chip, labelKey: null };
      }
      const labelKey = labelKeyOf(target, omitAngle);
      if (entry.labelKey !== labelKey) {
        clear(entry.chip);
        appendParts(entry.chip, pinLabelParts(target, omitAngle));
        entry.labelKey = labelKey;
      }
      entry.chip.classList.toggle('range-card-pin--active', target.id === latestActiveId);
      placeAt(stack, entry.chip, index);
      nextChips.set(target.id, entry);
    });
    for (const [id, entry] of chipEntries) if (!nextChips.has(id)) detach(entry.chip);
    chipEntries = nextChips;
  }

  function renderViewport(location) {
    const key = location && location.photo ? `${location.id}:photo` : '';
    if (key === lastLocationKey) return;
    lastLocationKey = key;
    if (viewportInstance) {
      viewportCache.set(viewportLocationId, viewportInstance.getViewport());
      viewportInstance = null;
      viewportLocationId = null;
    }
    clear(node);
    resetMarkers();
    if (!key) return;
    viewportInstance = photoViewport({
      photo: location.photo,
      initialViewport: viewportCache.get(location.id),
      onMarkerMove: () => labelVisibility.clearRevealed()
    });
    labelVisibility.wire(viewportInstance.node);
    viewportLocationId = location.id;
    node.appendChild(viewportInstance.node);
    node.appendChild(pickerZoomControls(viewportInstance));
  }

  // `location`: the active location (with a photo); `activeTargetId`: the
  // selected target or null; `omitAngle`: pin labels without the angle.
  function refresh({ location, activeTargetId, omitAngle = false }) {
    const activeChanged = hasRenderedOnce && activeTargetId !== null && activeTargetId !== latestActiveId;
    latestActiveId = activeTargetId;
    renderViewport(location);
    if (location) renderPins(location, omitAngle);
    if (activeChanged && viewportInstance) {
      const target = location.targets.find((tg) => tg.id === activeTargetId);
      if (target && target.coords) viewportInstance.centerOn(target.coords);
    }
    hasRenderedOnce = true;
  }

  function dispose() {
    lastLocationKey = undefined;
  }

  return { node, refresh, dispose };
}
