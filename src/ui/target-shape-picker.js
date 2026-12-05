// The target picker shared by Hit Probability, a location's target form and
// Settings' default target: a thumbnail per built-in target, the picked
// one's dimensioned drawing, and the size field(s) of the two the user
// sizes (Circle gong, Rectangle plate).
//
// `shape`: the one picked at first (target-shape.js), or null for the
// default, offered as a first tile when `defaultShape` is given. `sizes`:
// the size fields' first values by field id, where the caller remembers
// them; otherwise the shape's own, else round ones in the user's unit.
// `onPick`: a tile was tapped; `onSize(fieldId, valueM)`: a size was edited.
import { el, clear } from '../dom.js';
import { unitField } from './unit-field.js';
import { i18nSpan, applyI18nText } from '../i18n.js';
import { displayToSI, siToDisplay, roundForDisplay, unitChoice, FIELD_BOUNDS } from '../units.js';
import { getUnit } from '../prefs.js';
import { mToMm } from '../quantity.js';
import { loadTargetCatalog, loadTarget, targetThumbUrl, targetDetailUrl } from '../targets.js';
import { circleGongDetailSvg, rectPlateDetailSvg } from '../targets/custom-target-render.js';
import { TARGET_SIZE_FIELDS } from '../target-shape.js';
import { logDiagnostic } from '../debug-log.js';

// Round first sizes, one per unit system rather than one converted into
// the other: [m, in].
const FIRST_SIZES = { circleGongDiameter: [0.25, 10], rectPlateWidth: [0.4, 15], rectPlateHeight: [0.5, 20] };

function firstSize(fieldId) {
  const [metric, inches] = FIRST_SIZES[fieldId];
  return getUnit('smallLength') === 'in' ? displayToSI(fieldId, inches, 'in') : metric;
}

function sizeText(fieldId, valueM) {
  const unit = getUnit('smallLength');
  return String(roundForDisplay(fieldId, unit, siToDisplay(fieldId, valueM, unit)));
}

function unitSuffix(fieldId) {
  const choice = unitChoice(fieldId, getUnit('smallLength'));
  return choice ? ` ${choice.label}` : '';
}

// The dimensioned drawing of a user-sizeable target.
function sizedDetailSvg(shape) {
  if (shape.id === 'circle-gong') {
    return circleGongDetailSvg(`Ø ${sizeText('circleGongDiameter', shape.diameterM)}${unitSuffix('circleGongDiameter')}`);
  }
  const label = `${sizeText('rectPlateWidth', shape.widthM)} × ${sizeText('rectPlateHeight', shape.heightM)}${unitSuffix('rectPlateWidth')}`;
  return rectPlateDetailSvg(mToMm(shape.widthM), mToMm(shape.heightM), label);
}

export function targetShapePicker({ shape = null, defaultShape = null, sizes = {}, onPick = () => {}, onSize = () => {} } = {}) {
  let pickedId = shape ? shape.id : null;

  const sizeFields = {};
  for (const [targetId, names] of Object.entries(TARGET_SIZE_FIELDS)) {
    for (const [name, fieldId] of Object.entries(names)) {
      const own = shape && shape.id === targetId ? shape[name] : undefined;
      sizeFields[fieldId] = unitField({
        id: fieldId, ...FIELD_BOUNDS[fieldId], step: 0.005, value: own ?? sizes[fieldId] ?? firstSize(fieldId),
        onInput: () => { renderDetail(); onSize(fieldId, sizeFields[fieldId].getEngineValue()); }
      });
    }
  }
  const fieldsOf = (id) => Object.values(TARGET_SIZE_FIELDS[id] || {}).map((fieldId) => sizeFields[fieldId]);

  // The picked shape, or null for the default.
  function getShape() {
    if (pickedId === null) return null;
    const out = { id: pickedId };
    for (const [name, fieldId] of Object.entries(TARGET_SIZE_FIELDS[pickedId] || {})) out[name] = sizeFields[fieldId].getEngineValue();
    return out;
  }

  const buttons = new Map(); // target id (null: the default) → its tile
  const grid = el('div', { class: 'target-picker-grid' });
  // No src until the picked target is known to have a drawing.
  const detailImg = el('img', { alt: '', style: 'width:100%;max-width:260px;display:block;margin-bottom:10px;' });
  const errorLabel = el('p', { class: 'hint' });

  function renderDetail() {
    const shown = getShape() || defaultShape;
    if (!shown) return;
    detailImg.src = TARGET_SIZE_FIELDS[shown.id]
      ? `data:image/svg+xml,${encodeURIComponent(sizedDetailSvg(shown))}`
      : targetDetailUrl(shown.id).href;
  }

  function renderPicked() {
    for (const [id, button] of buttons) {
      button.className = 'target-picker-item' + (id === pickedId ? ' active' : '');
      button.setAttribute('aria-pressed', String(id === pickedId));
    }
    const shown = new Set(fieldsOf(pickedId));
    for (const field of Object.values(sizeFields)) field.node.style.display = shown.has(field) ? '' : 'none';
    renderDetail();
  }

  function showError() {
    applyI18nText(errorLabel, 'hitProbability.targetLoadError');
  }

  function tile(id, thumbId, labels) {
    const thumb = el('img', { src: targetThumbUrl(thumbId).href, alt: '', class: 'target-picker-thumb' });
    const button = el('button', { type: 'button', class: 'target-picker-item' }, [thumb, ...labels]);
    button.addEventListener('click', () => {
      pickedId = id;
      clear(errorLabel);
      renderPicked();
      onPick(id);
    });
    buttons.set(id, button);
    grid.appendChild(button);
  }
  const tileLabel = (key) => {
    const label = i18nSpan(key);
    label.className = 'target-picker-label';
    return label;
  };

  // allSettled, not all: one target failing to load must not blank the
  // grid. `ready` resolves once the grid is filled.
  const ready = Promise.allSettled(loadTargetCatalog().map((id) => loadTarget(id))).then((results) => {
    const targets = results.filter((r) => r.status === 'fulfilled').map((r) => r.value);
    const failedCount = results.length - targets.length;
    logDiagnostic(
      failedCount ? 'warn' : 'log',
      `[catalog:targets] ${targets.length}/${results.length} built-in targets loaded${failedCount ? ` (${failedCount} failed)` : ''}`
    );
    if (defaultShape) {
      const target = targets.find((candidate) => candidate.id === defaultShape.id);
      tile(null, defaultShape.id, [tileLabel('targetShape.default'), target ? tileLabel(target.nameKey) : null]);
    }
    for (const target of targets) tile(target.id, target.id, [tileLabel(target.nameKey)]);
    renderPicked();
    if (!targets.length) showError();
  });

  renderPicked();

  const sizesNode = el('div', {}, Object.values(sizeFields).map((field) => field.node));
  return {
    node: el('div', {}, [
      el('div', { class: 'field' }, [el('label', { i18n: 'hitProbability.targetLabel' }), grid, detailImg, errorLabel]),
      sizesNode
    ]),
    sizesNode,
    ready,
    getShape,
    // Whether the picked target's sizes are valid, marking those that aren't.
    validate: () => fieldsOf(pickedId).map((field) => field.validate()).every(Boolean),
    showError
  };
}
