import { el } from '../../dom.js';
import { unitField } from '../unit-field.js';
import { angleMeterButton } from '../angle-meter/angle-meter-button.js';
import { setPendingPlacement } from '../../location-placement-nav.js';
import { FIELD_BOUNDS } from '../../units.js';
import { degToRad } from '../../quantity.js';
import { targetShapePicker } from '../target-shape-picker.js';
import { usableTargetShape } from '../../target-shape.js';
import { getDefaultTargetShape } from '../../default-target-prefs.js';
import { isCoriolisEnabled } from '../../earth-effects-prefs.js';
import { shotPosition } from '../../shot-position.js';

const DEFAULT_VALUES = { name: '', notes: '', rangeM: 400, losAngleRad: 0 };

// Add/Edit form for one target within a location — name and notes are
// both optional free text, range/LoS angle are the same two fields the
// Range Solver's Fire! pane offers, just in plain unitField form here
// (this is a management-section form, not the arm's-length outdoor
// solver, so no need for big touch fields).
// `locationId`/`locationPhoto` are the parent location's id and photo (or
// null) — only when there's a photo AND this is an already-saved target
// (`initialValues.id` set — a brand-new one has nowhere to attach a pin
// to yet, same restriction a rifle's cartridges have against an unsaved
// rifle) does this form offer a "Place it" button, which hands off to
// location-placement-view.js's full-screen placement route rather than
// editing `coords` in place — that view commits the pin directly via
// saveUserLocation() on its own Done, independently of this form's own
// Save button, so `coords` is never part of this form's onSave payload.
// `siblingNames` (see locations-view.js) is every *other* target's name
// already at this location — for the live duplicate-name warning below,
// same non-blocking tier as bullet-form.js's/rifle-form.js's own.
// `location` (the parent record, optional) gives the camera clinometer the
// place for its true-north correction. The azimuth field (the target's
// direction from true north, for the Coriolis effect) is optional and only
// shown while the Coriolis switch is on; hidden, it keeps whatever the
// target already had.
export function targetForm({ initialValues = {}, locationId = null, locationPhoto = null, location = null, siblingNames = [], onSave, onCancel } = {}) {
  const values = { ...DEFAULT_VALUES, ...initialValues };

  const nameInput = el('input', { type: 'text', id: 'targetName', value: values.name || '' });
  const duplicateWarning = el('p', { class: 'hint warning', i18n: 'rangeSolverLocations.duplicateTargetNameWarning' });
  duplicateWarning.style.display = 'none';
  function refreshDuplicateWarning() {
    const raw = nameInput.value.trim();
    const match = raw !== '' && siblingNames.some((n) => n.trim().toLowerCase() === raw.toLowerCase());
    duplicateWarning.style.display = match ? '' : 'none';
  }
  nameInput.addEventListener('input', refreshDuplicateWarning);

  const notesInput = el('textarea', { id: 'targetNotes', rows: 3 });
  notesInput.value = values.notes || '';

  const rangeField = unitField({ id: 'targetRange', ...FIELD_BOUNDS.targetRange, step: 10, value: values.rangeM });
  const azimuthField = unitField({
    id: 'azimuth', ...FIELD_BOUNDS.azimuth, step: degToRad(1), value: values.azimuthRad ?? null, optional: true
  });
  azimuthField.node.style.display = isCoriolisEnabled() ? '' : 'none';
  const losAngleField = unitField({
    id: 'losAngle', ...FIELD_BOUNDS.losAngle, step: degToRad(1), value: values.losAngleRad,
    after: angleMeterButton({
      measureAzimuth: true,
      getPosition: () => shotPosition(location),
      onMeasure: (losAngleRad, azimuthRad) => {
        losAngleField.setEngineValue(losAngleRad);
        if (azimuthRad != null) azimuthField.setEngineValue(azimuthRad);
      }
    })
  });

  // Null or undefined: the default shape. Until the picker is touched it
  // stays as stored, even one this build can't draw (a newer build's) and
  // so shows as the default.
  let shape = values.shape;
  const takeShape = () => { shape = shapePicker.getShape(); };
  const shapePicker = targetShapePicker({
    shape: usableTargetShape(values.shape), defaultShape: getDefaultTargetShape(), onPick: takeShape, onSize: takeShape
  });

  const placeItButton = (locationPhoto && values.id) ? el('button', { type: 'button', class: 'secondary', i18n: 'rangeSolverLocations.placeItButton' }) : null;
  if (placeItButton) {
    placeItButton.addEventListener('click', () => {
      setPendingPlacement({ locationId, targetId: values.id, returnPath: '/locations', selectMode: false });
      location.hash = '#/locations/place';
    });
  }

  const saveButton = el('button', { i18n: 'rangeSolverLocations.saveTargetButton' });
  const cancelButton = el('button', { class: 'secondary', i18n: 'rangeSolverLocations.cancelButton' });

  // Every field's own live validation (red border + inline hint — range
  // required/in-bounds is now enforced the same way every other field's
  // is, via FIELD_BOUNDS.targetRange, replacing the old bespoke `rangeM
  // <= 0` check and its own errorRangeRequired message) is also the Save
  // gate — see bullet-form.js's own Save handler for the same pattern.
  saveButton.addEventListener('click', () => {
    const checks = [
      { ok: rangeField.validate(), node: rangeField.node },
      { ok: losAngleField.validate(), node: losAngleField.node },
      { ok: azimuthField.validate(), node: azimuthField.node },
      { ok: shapePicker.validate(), node: shapePicker.sizesNode }
    ];
    const firstInvalid = checks.find((c) => !c.ok);
    if (firstInvalid) {
      firstInvalid.node.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    if (onSave) {
      onSave({
        name: nameInput.value.trim() || null,
        notes: notesInput.value.trim() || null,
        rangeM: rangeField.getEngineValue(),
        losAngleRad: losAngleField.getEngineValue(),
        // No such field on a target that never had a direction.
        ...(azimuthField.getEngineValue() != null || values.azimuthRad != null ? { azimuthRad: azimuthField.getEngineValue() } : {}),
        coords: values.coords ?? null,
        // No such field at all on a target that never had a shape.
        ...(shape || values.shape ? { shape } : {})
      });
    }
  });
  cancelButton.addEventListener('click', () => { if (onCancel) onCancel(); });

  refreshDuplicateWarning();

  const node = el('div', { class: 'input-section nested' }, [
    el('div', { class: 'field' }, [el('label', { i18n: 'rangeSolverLocations.targetName' }), nameInput]),
    el('p', { class: 'hint', i18n: 'rangeSolverLocations.targetNameHint' }),
    duplicateWarning,
    el('div', { class: 'field' }, [el('label', { i18n: 'rangeSolverLocations.targetNotes' }), notesInput]),
    rangeField.node,
    losAngleField.node,
    azimuthField.node,
    shapePicker.node,
    placeItButton,
    el('div', { class: 'arsenal-form-actions' }, [saveButton, cancelButton])
  ]);

  return { node };
}
