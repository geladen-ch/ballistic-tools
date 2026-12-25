import { el, clear } from '../dom.js';
import { unitField } from '../ui/unit-field.js';
import { displayToSI, FIELD_BOUNDS } from '../units.js';
import { getUnit } from '../prefs.js';
import { rifleSection } from '../ui/sections/rifle-section.js';
import { cartridgeSection } from '../ui/sections/cartridge-section.js';
import { gunsSummary } from '../ui/sections/guns-summary.js';
import { atmosphereSection } from '../ui/sections/atmosphere-section.js';
import { downloadButton } from '../ui/download-button.js';
import { t, i18nSpan, applyI18nText } from '../i18n.js';
import { svgEl } from '../svg.js';
import { downloadFile } from '../download.js';
import { computeSingleShot } from '../engine/single-shot.js';
import { computeSpotterCorrected } from '../engine/spotter-corrected.js';
import { computeFullAuto } from '../engine/full-auto.js';
import { loadTargetCatalog, loadTarget, loadTargetFunction, loadTargetScoringBounds, targetResultUrl, targetBoundsAboutAim } from '../targets.js';
import { targetShapePicker } from '../ui/target-shape-picker.js';
import {
  circleGongGeometry, rectPlateGeometry,
  circleGongResultSvg, rectPlateResultSvg
} from '../targets/custom-target-render.js';
import { logDiagnostic } from '../debug-log.js';
import {
  getImpactColorHex, onImpactColorChange,
  IMPACT_EDGE_WHITE_RATIO, IMPACT_EDGE_DARK_RATIO, IMPACT_EDGE_WHITE_COLOR, IMPACT_EDGE_DARK_COLOR
} from '../hit-probability-prefs.js';
import { loadHitProbabilityState, saveHitProbabilityState } from '../hit-probability-state.js';
import { getTypicalConditionErrors, setTypicalConditionErrors } from '../typical-condition-errors.js';
import { presetUnitField as sharedPresetUnitField, RIG_PRESET_KEY } from '../ui/precision-preset-field.js';
import { HIT_PROBABILITY_PRESETS, HIT_PROBABILITY_DEFAULT_PRESET_KEY } from '../hit-probability-presets.js';
import { ELLIPSE_95_FACTOR } from '../engine/dispersion-sources.js';
import { riflePrecisionInputs } from '../ui/rifle-precision-inputs.js';
import { fullAutoInputs } from '../ui/full-auto-inputs.js';
import { resolveBurstDispersion, burstRounds, effectivePatternKey, FULL_AUTO_CUSTOM_PATTERN_KEY } from '../full-auto-presets.js';
import { mToMm, fractionToPercent, mradToRad } from '../quantity.js';

// The preset ladders (hit-probability-presets.js): the tool's own fields,
// plus muzzle velocity SD, shared with the Truing Session like the
// rifle-precision ladders (bench precision, shooter skill; see
// ui/rifle-precision-inputs.js).
const PRESETS = HIT_PROBABILITY_PRESETS;
const DEFAULT_PRESET_KEY = HIT_PROBABILITY_DEFAULT_PRESET_KEY;

// How long the "Saved" / "Loaded" note beside the typical buttons stays.
const TYPICAL_STATUS_MS = 2500;

const SCENARIOS = ['singleShot', 'spotterCorrected', 'fullAuto'];
const DEFAULT_SCENARIO = 'singleShot';

const SAMPLE_IMPACT_COUNT = 200;

// SVG presentation attributes (fill="...", stroke="...") can't embed
// var(--x) the way a stylesheet rule can, so the illustration's plotted
// colors are read live off the actual CSS custom properties instead of a
// hardcoded hex — otherwise they'd stay frozen at one theme's values and
// go unreadable (or just wrong) once a different theme (base.css's
// .theme-dark/.theme-high-contrast-light/.theme-high-contrast-dark) swaps
// the palette. Re-read on every renderIllustration() call, which already
// re-runs on every recompute and on mount, so it never needs its own
// change listener.
function cssVar(name) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}
// A sample impact's true footprint at 1x zoom / "Impacts to scale" on —
// SVG units are millimeters (see pxPerMeter), so this is a literal 10mm
// bullet-hole diameter drawn to the target's own real-world scale.
const SAMPLE_IMPACT_DIAMETER_MM = 10;
// Every impact-color option (hit-probability-prefs.js's IMPACT_COLOR_
// CHOICES) draws with the same dark/white dual edge around its fill —
// see IMPACT_EDGE_* there, now shared with the Rifle Precision
// Calculator's own impacts rather than defined twice. Being ratios of
// the dot's own fill radius, the edge scales with zoom/"Impacts to
// scale" exactly like the dot itself (see applyZoom()).
const IMPACT_DOT_WHITE_RING_RATIO = IMPACT_EDGE_WHITE_RATIO;
const IMPACT_DOT_DARK_RING_RATIO = IMPACT_EDGE_DARK_RATIO;
const IMPACT_DOT_WHITE_RING_COLOR = IMPACT_EDGE_WHITE_COLOR;
const IMPACT_DOT_DARK_RING_COLOR = IMPACT_EDGE_DARK_COLOR;
// Point-of-aim cross and mean-POI ring: the mark's own stroke width and
// the width of each of its two border bands (white, then dark — see
// appendHaloed()), in SVG units (mm at the target's own scale).
const MARKER_STROKE_WIDTH = 4;
const MARKER_EDGE_WIDTH = 2.5;
// Point-of-aim cross half-length and mean-POI ring radius, same SVG units.
// The ring is wide enough that, with its bands, it clears the cross's own
// banded arms and so stays readable when the two marks coincide: its inner
// band edge (radius minus half the banded width) sits outside the cross's
// banded half-width.
const POA_CROSS_HALF_LENGTH = 30;
const MEAN_POI_RING_RADIUS = 16;
// The two marks' own core colors — fixed rather than theme tokens, since
// they sit on the target itself inside fixed white/dark bands: a light
// theme --text or --analysis would vanish into the white band. Point of
// aim is plain black and white — a dark core inside the white and dark
// bands — so it never competes with a target's own colors (several have
// green centers) or the user's impact color; on a light target it reads
// as a dark cross, on a black aiming mark as a white-outlined one. The
// ring keeps the --analysis blue family it has always been drawn in.
// Mirrored by base.css's .legend-swatch-poa/.legend-swatch-poi.
const POA_MARK_COLOR = IMPACT_EDGE_DARK_COLOR;
const MEAN_POI_MARK_COLOR = '#1f78c8';
// Fraction of the target's own native extent added as breathing room at
// 1x zoom, so its edge doesn't sit flush against the viewBox boundary.
const FIT_MARGIN_RATIO = 0.04;
// Manual zoom range around the 1x baseline — which always fits the
// target's own source SVG exactly, regardless of the simulation's
// dispersion (see computeBaseHalfExtent()). 4x in for inspecting a tight
// group against the target itself, down to 0.25x out for a wider look
// than the target's own extent.
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 4;
const ZOOM_STEP = 0.05;
const ZOOM_DEFAULT = 1;

// Cookie-backed (survives navigation and an app restart — see
// hit-probability-state.js) state for the Uncertainty and Simulation
// panels. Module-level rather than in shot-state.js because none of this
// is shared with any other view (unlike rifle/cartridge/atmosphere, which
// shot-state.js already covers for this page too — see rifleSection()/
// cartridgeSection()/atmosphereSection() below). A plain object,
// reassigned from the cookie at the top of every mount() (see there) and
// written to (in memory + cookie) on every change via setPanelState()
// below; the module-load-time read here just gives the module-scope
// helpers below (presetUnitField() etc.) something to close over before
// the first mount() call exists.
let panelState = loadHitProbabilityState() || {};

function persistedValue(key, defaultValue) {
  return key in panelState ? panelState[key] : defaultValue;
}

// The only thing that should ever write to panelState — keeps the
// in-memory object and the cookie from drifting apart. `patch` is merged
// into both, same shallow-merge shape saveHitProbabilityState() itself
// uses.
function setPanelState(patch) {
  Object.assign(panelState, patch);
  saveHitProbabilityState(patch);
}

// Thin wrapper around ui/precision-preset-field.js's generic version
// — every call site below keeps its original
// two-argument shape (`presetUnitField('fieldId', {...})`), resolving
// this page's own PRESETS/DEFAULT_PRESET_KEY lookup and cookie-backed
// panelState the shared module takes as plain parameters.
function presetUnitField(id, { max, step, onInput }) {
  return sharedPresetUnitField({
    id, presetList: PRESETS[id], defaultKey: DEFAULT_PRESET_KEY[id], labelPrefix: 'hitProbability.presetLabels.',
    max, step, onInput,
    getPersisted: persistedValue, setPersisted: setPanelState
  });
}

// A user on yards gets a round 600 yd default rather than whatever a
// straight 600 m conversion happens to land on (656.2 yd) — only used
// when there's no persisted value yet (see persistedValue()/panelState).
function roundDistanceDefault(fieldId, metricValue, yardValue) {
  return getUnit('distance') === 'yd' ? displayToSI(fieldId, yardValue, 'yd') : metricValue;
}

// A unitField() with no preset selector, still persisted across
// navigation the same way (target range, aiming offsets, battle zero).
function persistedUnitField(id, { onInput, ...rest }) {
  let field;
  const initialValue = persistedValue(id, rest.value);
  field = unitField({
    ...rest, id, value: initialValue,
    onInput: () => {
      setPanelState({ [id]: field.getEngineValue() });
      if (onInput) onInput();
    }
  });
  return field;
}

function persistedCheckbox(id, labelKey, defaultChecked, onChange) {
  const checkbox = el('input', { type: 'checkbox', id });
  checkbox.checked = persistedValue(id, defaultChecked);
  const row = el('label', { class: 'checkbox-field' }, [checkbox, i18nSpan(labelKey)]);
  checkbox.addEventListener('change', () => {
    setPanelState({ [id]: checkbox.checked });
    onChange();
  });
  return { checkbox, row };
}

function persistedSelect(id, options, defaultValue, onChange) {
  const select = el('select', { id }, options);
  select.value = persistedValue(id, defaultValue);
  select.addEventListener('change', () => {
    setPanelState({ [id]: select.value });
    onChange();
  });
  return select;
}

export function mount(container) {
  clear(container);
  let disposed = false;

  // Reloaded fresh from the cookie on every mount (same convention as
  // trajectory-view.js's own loadTrajectoryInputsState() call) rather than
  // relying solely on the module-load-time read above — the module-scope
  // helpers (presetUnitField() etc.) all close over this same `panelState`
  // binding, so reassigning it here is picked up by every one of them
  // without needing to move their definitions inside mount().
  panelState = loadHitProbabilityState() || {};

  // ---- Rifle & Bullet (shared active gun configuration with Trajectory —
  // never rendered here, just read for their engine values; see
  // guns-summary.js for the visible stand-in and guns-view.js for where
  // this configuration is actually edited) ----
  const rifle = rifleSection({
    onInput: () => recompute(),
    onLibraryCartridgeChange: (c) => { cartridge.setLibraryCartridge(c); applyActiveCartridgeExtras(c); }
  });
  const cartridge = cartridgeSection({ onInput: () => recompute() });
  const guns = gunsSummary();

  // ---- Parameters (rifle/bullet summary + uncertainty inputs) ----
  const muzzleVelocitySDField = presetUnitField('muzzleVelocitySD', { max: 20, step: 0.5, onInput: () => recompute() });
  const muzzleVelocitySDRigHint = el('p', { class: 'hint', i18n: 'hitProbability.thisRigMuzzleVelocitySDHint' });
  muzzleVelocitySDRigHint.style.display = 'none';

  const precisionInputs = riflePrecisionInputs({ getPersisted: persistedValue, setPersisted: setPanelState, onInput: () => recompute() });

  // Reflects the currently active rifle+cartridge selection's own optional
  // muzzleVelocitySD/precision (see cartridge-form.js) onto the "This
  // rig's" affordances: a preset-select option for muzzle velocity SD (see
  // presetUnitField()'s own setRigValue()), and the rifle-precision block's
  // own (see rifle-precision-inputs.js). Called by
  // rifleSection's onLibraryCartridgeChange, so on every rifle/cartridge
  // change (including back to "Other", or a cartridge with neither field
  // set, both of which clear everything below).
  //
  // The cartridge's own values are selected ("default to specified values")
  // only when the cartridge differs from the one this tool last saw: the
  // same cartridge is reported again on every mount and once the stored
  // selection is restored, and must then leave the user's own pick alone --
  // a "This rig's" pick stays one (tracking the Arsenal value), anything
  // else stays as picked.
  function applyActiveCartridgeExtras(extras) {
    const cartridgeKey = extras ? `${extras.rifleId}/${extras.cartridgeId}` : null;
    const lastKey = persistedValue('rigCartridgeKey', undefined);
    // Nothing recorded yet (state from before this was tracked): treat it as the same cartridge.
    const cartridgeChanged = lastKey !== undefined && lastKey !== cartridgeKey;
    if (lastKey !== cartridgeKey) setPanelState({ rigCartridgeKey: cartridgeKey });

    const sdValue = extras && extras.muzzleVelocitySD != null ? extras.muzzleVelocitySD : null;
    const sdPick = persistedValue('muzzleVelocitySDPreset', undefined);
    const sdRigWanted = cartridgeChanged || !sdPick || sdPick === RIG_PRESET_KEY;
    muzzleVelocitySDField.setRigValue(sdValue, { autoSelect: sdValue != null && sdRigWanted });
    muzzleVelocitySDRigHint.style.display = sdValue != null ? '' : 'none';

    precisionInputs.setRigPrecision(extras && extras.precision ? extras.precision : null,
      { force: cartridgeChanged || precisionInputs.rigStillWanted() });

    recompute();
  }

  // The Full auto scenario takes its weapon dispersion and shooter from its own pattern and shooter class; of this
  // section it uses the muzzle velocity SD and the Position choice only.
  const fullAutoParametersHint = el('p', { class: 'hint', i18n: 'hitProbability.fullAutoParametersHint' });
  fullAutoParametersHint.style.display = 'none';
  const ownErrorsSection = el('div', { class: 'input-section' }, [
    el('h3', { i18n: 'hitProbability.ownErrorsHeading' }),
    fullAutoParametersHint,
    muzzleVelocitySDField.node,
    muzzleVelocitySDRigHint,
    precisionInputs.node
  ]);

  const distanceMedianErrorField = presetUnitField('distanceMedianError', { max: FIELD_BOUNDS.distanceMedianError.max, step: 0.001, onInput: () => recompute() });
  const tempMedianErrorField = presetUnitField('tempMedianError', { max: 20, step: 0.1, onInput: () => recompute() });
  const pressureMedianErrorField = presetUnitField('pressureMedianError', { max: FIELD_BOUNDS.pressureMedianError.max, step: 50, onInput: () => recompute() });
  const windMedianErrorField = presetUnitField('windMedianError', { max: 10, step: 0.1, onInput: () => recompute() });

  const { checkbox: movingTargetToggle, row: movingTargetToggleRow } =
    persistedCheckbox('movingTargetEnabled', 'hitProbability.movingTargetToggleLabel', false, () => {
      applyMovingTargetVisibility();
      recompute();
    });
  const movingTargetSpeedErrorField = presetUnitField('movingTargetSpeedError', { max: FIELD_BOUNDS.movingTargetSpeedError.max, step: 0.01, onInput: () => recompute() });
  const movingTargetSpeedErrorRow = el('div', {}, [movingTargetSpeedErrorField.node]);

  const conditionErrorsSection = el('div', { class: 'input-section' }, [
    el('h3', { i18n: 'hitProbability.conditionErrorsHeading' }),
    distanceMedianErrorField.node,
    tempMedianErrorField.node,
    pressureMedianErrorField.node,
    windMedianErrorField.node,
    movingTargetToggleRow,
    movingTargetSpeedErrorRow,
    typicalActions()
  ]);

  // "Save typical" / "Load typical": the condition errors above, with the
  // moving target's toggle and speed (on the Simulation tab), as the
  // typical set the Range Solver's scope view computes its hit
  // probability with (typical-condition-errors.js).
  let typicalStatusTimer = null;
  function typicalActions() {
    const saveButton = el('button', { type: 'button', class: 'secondary', id: 'saveTypicalConditionErrors', i18n: 'hitProbability.saveTypical' });
    const loadButton = el('button', { type: 'button', class: 'secondary', id: 'loadTypicalConditionErrors', i18n: 'hitProbability.loadTypical' });
    const status = el('span', { class: 'hp-typical-status', role: 'status' });
    const showStatus = (key) => {
      applyI18nText(status, key);
      if (typicalStatusTimer !== null) clearTimeout(typicalStatusTimer);
      typicalStatusTimer = setTimeout(() => {
        typicalStatusTimer = null;
        status.removeAttribute('data-i18n');
        status.textContent = '';
      }, TYPICAL_STATUS_MS);
    };
    saveButton.addEventListener('click', () => {
      if (setTypicalConditionErrors(currentTypicalConditionErrors())) showStatus('hitProbability.typicalSaved');
      else showStatus('hitProbability.typicalInvalid');
    });
    loadButton.addEventListener('click', () => {
      applyTypicalConditionErrors(getTypicalConditionErrors());
      showStatus('hitProbability.typicalLoaded');
    });
    return el('div', { class: 'hp-typical-actions' }, [saveButton, loadButton, status]);
  }

  function currentTypicalConditionErrors() {
    return {
      distanceMedianError: distanceMedianErrorField.getEngineValue(),
      tempMedianErrorC: tempMedianErrorField.getEngineValue(),
      pressureMedianErrorPa: pressureMedianErrorField.getEngineValue(),
      windMedianErrorMs: windMedianErrorField.getEngineValue(),
      movingTarget: {
        enabled: movingTargetToggle.checked,
        speedMs: movingTargetSpeedField.getEngineValue(),
        speedMedianError: movingTargetSpeedErrorField.getEngineValue()
      }
    };
  }

  function applyTypicalConditionErrors(set) {
    distanceMedianErrorField.setValue(set.distanceMedianError);
    tempMedianErrorField.setValue(set.tempMedianErrorC);
    pressureMedianErrorField.setValue(set.pressureMedianErrorPa);
    windMedianErrorField.setValue(set.windMedianErrorMs);
    movingTargetSpeedField.setValue(set.movingTarget.speedMs);
    movingTargetSpeedErrorField.setValue(set.movingTarget.speedMedianError);
    movingTargetToggle.checked = set.movingTarget.enabled;
    setPanelState({ movingTargetEnabled: set.movingTarget.enabled });
    applyMovingTargetVisibility();
    recompute();
  }

  const parametersPanel = el('div', { class: 'card input-panel' }, [guns.node, ownErrorsSection, conditionErrorsSection]);

  // ---- Simulation ----
  const initialScenario = persistedValue('scenario', DEFAULT_SCENARIO);
  let currentScenario = initialScenario;
  const scenarioSelect = persistedSelect(
    'scenario',
    SCENARIOS.map((s) => el('option', { value: s, i18n: `hitProbability.scenario${s[0].toUpperCase()}${s.slice(1)}` })),
    initialScenario,
    () => {
      currentScenario = scenarioSelect.value;
      applyScenarioVisibility();
      recompute();
    }
  );

  // Both scenario-specific inputs live together with the scenario picker
  // itself — the "Scenario" heading doubles as the select's own label, so
  // it isn't repeated as a separate <label> right underneath.
  const sightingShotCountField = persistedUnitField('sightingShotCount', {
    min: 1, max: 5, step: 1, value: 1,
    extraCheck: (v) => (Number.isInteger(v) ? null : t('fields.errorInteger')),
    onInput: () => recompute()
  });
  const spotterMeasureField = presetUnitField('spotterMeasure', { max: FIELD_BOUNDS.spotterMeasure.max, step: mradToRad(0.05), onInput: () => recompute() });
  sightingShotCountField.node.style.display = 'none';
  spotterMeasureField.node.style.display = 'none';
  const fullAuto = fullAutoInputs({ getPersisted: persistedValue, setPersisted: setPanelState, onInput: () => recompute() });
  fullAuto.node.style.display = 'none';
  const scenarioSection = el('div', { class: 'input-section' }, [
    el('h3', { i18n: 'hitProbability.scenarioLabel' }),
    el('div', { class: 'field' }, [scenarioSelect]),
    sightingShotCountField.node,
    spotterMeasureField.node,
    fullAuto.node
  ]);

  const targetRangeField = persistedUnitField('targetRange', { min: 10, max: 5000, step: 10, value: roundDistanceDefault('targetRange', 600, 600), onInput: () => recompute() });
  const atmosphere = atmosphereSection({ includeWind: false, onInput: () => recompute() });

  const movingTargetSpeedField = presetUnitField('movingTargetSpeed', { max: 30, step: 0.5, onInput: () => recompute() });

  function applyMovingTargetVisibility() {
    movingTargetSpeedErrorRow.style.display = movingTargetToggle.checked ? '' : 'none';
    movingTargetSpeedField.node.style.display = movingTargetToggle.checked ? '' : 'none';
  }
  applyMovingTargetVisibility();

  const { checkbox: battleZeroToggle, row: battleZeroToggleRow } =
    persistedCheckbox('battleZeroEnabled', 'hitProbability.battleZeroToggleLabel', false, () => {
      battleZeroField.node.style.display = battleZeroToggle.checked ? '' : 'none';
      recompute();
    });
  const battleZeroField = persistedUnitField('battleZeroRange', { min: 0, max: 5000, step: 10, value: 100, onInput: () => recompute() });
  battleZeroField.node.style.display = battleZeroToggle.checked ? '' : 'none';

  const aimOffsetXField = persistedUnitField('aimOffsetX', { ...FIELD_BOUNDS.aimOffsetX, step: 0.005, value: 0, onInput: () => recompute() });
  const aimOffsetYField = persistedUnitField('aimOffsetY', { ...FIELD_BOUNDS.aimOffsetY, step: 0.005, value: 0, onInput: () => recompute() });

  // Major/Minor power factor — only meaningful for targets whose zones
  // carry both scoreMajor and scoreMinor instead of a plain score (the two
  // IPSC cardboard targets, so far). It never touches hitProbability()
  // itself — A/C/D are the same regions either way — only which point
  // value each zone's probability gets weighted by for "Score % of
  // Maximum" (see applyPowerFactorScores(), which resolves each zone's
  // effective .score in place, the same way refreshCustomTargetArtwork()
  // overwrites targetData's other derived fields).
  const powerFactorSelect = persistedSelect(
    'ipscPowerFactor',
    ['major', 'minor'].map((k) => el('option', { value: k, i18n: `hitProbability.powerFactor${k[0].toUpperCase()}${k.slice(1)}` })),
    'minor',
    () => { applyPowerFactorScores(); recompute(); }
  );
  const powerFactorRow = el('div', { class: 'field' }, [el('label', { i18n: 'hitProbability.powerFactorLabel' }), powerFactorSelect]);
  powerFactorRow.style.display = 'none';

  // Resolves each of the current target's zones' effective .score from the
  // power-factor select — a no-op for every target whose zones carry a
  // plain, fixed score (i.e. everything except the two IPSC targets).
  function applyPowerFactorScores() {
    if (!targetData || !targetData.zones.length || targetData.zones[0].scoreMajor === undefined) return;
    const useMajor = powerFactorSelect.value === 'major';
    for (const zone of targetData.zones) zone.score = useMajor ? zone.scoreMajor : zone.scoreMinor;
  }

  // The picked target and the sizes of the two user-sizeable ones. A size
  // edit redoes more than a plain recompute(): the target's geometry and
  // artwork derive from it too — see refreshCustomTargetArtwork() below.
  let currentTargetId = persistedValue('targetId', loadTargetCatalog()[0]);
  const targetPicker = targetShapePicker({
    shape: { id: currentTargetId },
    sizes: panelState,
    onPick: (id) => selectTarget(id),
    onSize: (fieldId, valueM) => {
      setPanelState({ [fieldId]: valueM });
      refreshCustomTargetArtwork();
      recompute();
    }
  });

  // `resetZoom` is false only for the initial restore right after mount
  // (see the catalog-load callback below), so a remount picks the manual
  // zoom/"Impacts to scale" state back up from panelState instead of
  // snapping it back to defaults; an explicit picker click still resets
  // both, since a different target's natural 1x fit differs.
  function selectTarget(id, { resetZoom = true } = {}) {
    currentTargetId = id;
    setPanelState({ targetId: id });
    loadCurrentTarget(resetZoom);
  }

  const simulationPanel = el('div', { class: 'card input-panel' }, [
    scenarioSection,
    targetRangeField.node,
    targetPicker.node,
    powerFactorRow,
    atmosphere.node,
    movingTargetSpeedField.node,
    battleZeroToggleRow,
    battleZeroField.node,
    aimOffsetXField.node,
    aimOffsetYField.node
  ]);
  simulationPanel.style.display = 'none';

  // ---- Tab switcher ----
  const panels = { parameters: parametersPanel, simulation: simulationPanel };
  const tabs = [
    { key: 'parameters', labelKey: 'hitProbability.tabParameters' },
    { key: 'simulation', labelKey: 'hitProbability.tabSimulation' }
  ];
  const tabButtons = tabs.map((tab) => {
    const btn = el('button', { type: 'button', class: 'tab-btn' + (tab.key === 'parameters' ? ' active' : ''), i18n: tab.labelKey });
    btn.addEventListener('click', () => {
      for (const b of tabButtons) b.className = 'tab-btn';
      btn.className = 'tab-btn active';
      for (const key of Object.keys(panels)) panels[key].style.display = key === tab.key ? '' : 'none';
    });
    return btn;
  });
  const tabBar = el('div', { class: 'section-tabs' }, tabButtons);

  // ---- Output ----
  const totalProbabilityValue = el('div', { class: 'result-number' }, ['—']);
  const totalProbabilityLabel = el('div', { class: 'status', i18n: 'hitProbability.totalProbabilityLabel' });
  const totalProbabilityCard = el('div', { class: 'card', style: 'text-align:center;' }, [
    totalProbabilityLabel,
    totalProbabilityValue
  ]);

  // Full auto only: the expected number of hits of the burst, and the probability of k or more hits.
  const expectedHitsValue = el('div', { class: 'value', text: '—' });
  const hitCountBody = el('tbody');
  const hitCountCard = el('div', { class: 'card' }, [
    el('h2', { i18n: 'hitProbability.hitCountHeading' }),
    el('div', { class: 'result-row' }, [el('div', { class: 'result-stat' }, [expectedHitsValue, el('div', { class: 'label', i18n: 'hitProbability.expectedHitsLabel' })])]),
    el('div', { class: 'scroll-x' }, [el('table', {}, [
      el('thead', {}, [el('tr', {}, [el('th', { i18n: 'hitProbability.hitCountHits' }), el('th', { i18n: 'hitProbability.hitCountProbability' })])]),
      hitCountBody
    ])])
  ]);
  hitCountCard.style.display = 'none';

  // A per-zone-breakdown + contribution-table pair. Single shot only ever
  // shows one of these ("primary", with the generic headings); Spotter-
  // corrected relabels "primary" to the sighting shot's own heading and
  // reveals a second instance ("secondary") for the corrected shot —
  // rather than building three separate DOM trees, applyScenarioVisibility()
  // just swaps which headings/visibility apply to these same two.
  function buildResultSection() {
    const perZoneHeading = el('h2', {});
    const zoneBars = el('div', { class: 'zone-bars' });
    const scoreOfMaxValue = el('div', { class: 'result-stat' }, [
      el('div', { class: 'value', text: '—' }),
      el('div', { class: 'label', i18n: 'hitProbability.scoreOfMaxLabel' })
    ]);
    const perZoneCard = el('div', { class: 'card' }, [
      perZoneHeading,
      zoneBars,
      el('div', { class: 'result-row', style: 'margin-top:16px;' }, [scoreOfMaxValue])
    ]);

    const contributionHeading = el('h2', {});
    const contributionBody = el('tbody');
    const contributionCard = el('div', { class: 'card' }, [
      contributionHeading,
      el('div', { class: 'scroll-x' }, [
        el('table', {}, [
          el('thead', {}, [el('tr', {}, [
            el('th', { i18n: 'hitProbability.contribSource' }),
            el('th', { i18n: 'hitProbability.contribHorizontal' }),
            el('th', { i18n: 'hitProbability.contribVertical' }),
            el('th', { i18n: 'hitProbability.contribTotal' })
          ])]),
          contributionBody
        ])
      ])
    ]);

    return { perZoneCard, perZoneHeading, zoneBars, scoreOfMaxValue, contributionCard, contributionHeading, contributionBody };
  }

  const primaryResult = buildResultSection();
  const secondaryResult = buildResultSection();
  secondaryResult.perZoneCard.style.display = 'none';
  secondaryResult.contributionCard.style.display = 'none';

  const illustrationSvgContainer = el('div', { class: 'illustration-svg' });
  const legendConditionsItem = el('div', { class: 'legend-item' }, [el('span', { class: 'legend-swatch legend-swatch-conditions' }), i18nSpan('hitProbability.legendConditionsError')]);
  const legendOwnPrecisionItem = el('div', { class: 'legend-item' }, [el('span', { class: 'legend-swatch legend-swatch-own-precision' }), i18nSpan('hitProbability.legendOwnPrecisionError')]);
  // Full auto: the first round's own ellipse and dots (the others are the later rounds').
  const legendFirstRoundItem = el('div', { class: 'legend-item' }, [el('span', { class: 'legend-swatch legend-swatch-own-precision' }), i18nSpan('hitProbability.legendFirstRound')]);
  legendConditionsItem.style.display = 'none';
  legendOwnPrecisionItem.style.display = 'none';
  legendFirstRoundItem.style.display = 'none';
  const legendEllipseLabel = i18nSpan('hitProbability.legendEllipse');
  const legendImpactsLabel = i18nSpan('hitProbability.legendImpacts');
  // Both swatches' actual color comes from the user's impact-color pick
  // (hit-probability-prefs.js), not a fixed CSS token — see applyImpactColor()
  // below, which sets --hp-impact-color on each directly (base.css's
  // .legend-swatch-ellipse/-impacts read it with a var(--accent) fallback).
  const legendEllipseSwatch = el('span', { class: 'legend-swatch legend-swatch-ellipse' });
  const legendImpactsSwatch = el('span', { class: 'legend-swatch legend-swatch-impacts' });
  const legend = el('div', { class: 'legend' }, [
    el('div', { class: 'legend-item' }, [el('span', { class: 'legend-swatch legend-swatch-poa' }), i18nSpan('hitProbability.legendPOA')]),
    el('div', { class: 'legend-item' }, [el('span', { class: 'legend-swatch legend-swatch-poi' }), i18nSpan('hitProbability.legendMeanPOI')]),
    el('div', { class: 'legend-item' }, [legendEllipseSwatch, legendEllipseLabel]),
    el('div', { class: 'legend-item' }, [legendImpactsSwatch, legendImpactsLabel]),
    legendConditionsItem,
    legendOwnPrecisionItem,
    legendFirstRoundItem
  ]);
  // Persisted the same way as the Uncertainty/Simulation fields (see
  // panelState above), but reapplied only on the initial target load after
  // a remount — switching targets from the picker still resets both to
  // their defaults (see loadCurrentTarget()'s own resetZoom argument),
  // since a different target's natural 1x fit differs.
  let manualZoom = persistedValue('illustrationZoom', ZOOM_DEFAULT);
  let impactsToScale = persistedValue('impactsToScale', true);
  const zoomValueLabel = el('span', { class: 'range-slider-value', text: `${manualZoom.toFixed(2)}×` });
  const zoomSlider = el('input', {
    type: 'range', id: 'illustrationZoom', min: String(ZOOM_MIN), max: String(ZOOM_MAX), step: String(ZOOM_STEP), value: String(manualZoom)
  });
  zoomSlider.addEventListener('input', () => {
    manualZoom = parseFloat(zoomSlider.value);
    setPanelState({ illustrationZoom: manualZoom });
    zoomValueLabel.textContent = `${manualZoom.toFixed(2)}×`;
    applyZoom();
  });
  const zoomRow = el('div', { class: 'field' }, [
    el('label', {}, [i18nSpan('hitProbability.zoomLabel'), zoomValueLabel]),
    zoomSlider
  ]);
  const impactsToScaleCheckbox = el('input', { type: 'checkbox', id: 'impactsToScale' });
  impactsToScaleCheckbox.checked = impactsToScale;
  impactsToScaleCheckbox.addEventListener('change', () => {
    impactsToScale = impactsToScaleCheckbox.checked;
    setPanelState({ impactsToScale });
    applyZoom();
  });
  const impactsToScaleRow = el('label', { class: 'checkbox-field' }, [impactsToScaleCheckbox, i18nSpan('hitProbability.impactsToScaleLabel')]);
  const illustrationCard = el('div', { class: 'card' }, [
    el('div', { class: 'card-header-row' }, [
      el('h2', { i18n: 'hitProbability.illustrationHeading' }),
      downloadButton({ label: t('hitProbability.downloadIllustrationSvg'), onClick: () => exportTargetIllustration() })
    ]),
    zoomRow,
    impactsToScaleRow,
    el('div', { class: 'illustration-wrap' }, [illustrationSvgContainer, legend])
  ]);

  const results = el('div', { class: 'tool-results' }, [
    totalProbabilityCard,
    primaryResult.perZoneCard, secondaryResult.perZoneCard,
    hitCountCard,
    illustrationCard,
    primaryResult.contributionCard, secondaryResult.contributionCard
  ]);

  container.appendChild(el('div', {}, [
    el('h1', { i18n: 'hitProbability.title' }),
    el('p', { i18n: 'hitProbability.intro' }),
    el('div', { class: 'tool-layout' }, [
      el('div', {}, [tabBar, parametersPanel, simulationPanel]),
      results
    ])
  ]));

  // ---- Target data / SVG (reloaded whenever the picker changes) ----
  let targetData = null;
  let targetHitProbability = null;
  // the scoring module's own extent about the point of aim, when it states one (see targets.js)
  let targetScoringBounds = null;
  let overlayGroup = null;
  let illustrationSvgRoot = null;
  let targetLoadGeneration = 0;
  // The 1x-zoom half-extent (in SVG units, square, symmetric around the
  // target's own point of aim) — fits the target's own source SVG exactly
  // and is fixed once per target load; never touched by recompute()/the
  // simulation's dispersion. The manual zoom slider scales this.
  let baseHalfExtent = 0;
  // manualZoom/impactsToScale themselves are declared above, alongside the
  // zoom slider and "Impacts to scale" checkbox they back.
  // The sample-impact dots from the last renderIllustration() call — each
  // entry is its dark/white/fill trio of <circle> elements (see
  // IMPACT_DOT_*_RING_RATIO above) — so applyZoom() can resize them in
  // place (toggling "Impacts to scale" or moving the slider must never
  // regenerate the random scatter) and applyImpactColor() can recolor just
  // the fill circle when the user picks a different impact color.
  let sampleCircles = [];
  // The 95%-dispersion ellipse drawn in the impact color (as opposed to
  // the spotter-corrected scenario's own conditions-/own-precision-error
  // ellipses, which stay in their own theme colors) — kept so
  // applyImpactColor() can restroke it without a full re-render.
  let sampleEllipseEl = null;

  // 1x zoom fits the target's own source SVG exactly, regardless of the
  // simulation's results — half-extent from the point of aim out to
  // whichever native edge is farthest (so an off-center POA, should one
  // ever exist, would still show the whole target), squared off so both
  // axes use the larger of the two, plus a small margin.
  function computeBaseHalfExtent() {
    const { pointOfAim, pxPerMeter } = targetData.resultSvg;
    const nativeW = targetData.widthM * pxPerMeter;
    const nativeH = targetData.heightM * pxPerMeter;
    const halfWidthNeeded = Math.max(pointOfAim.x, nativeW - pointOfAim.x);
    const halfHeightNeeded = Math.max(pointOfAim.y, nativeH - pointOfAim.y);
    return Math.max(halfWidthNeeded, halfHeightNeeded) * (1 + FIT_MARGIN_RATIO);
  }

  // The live dimensions to hand a custom target's own hitProbability() as
  // its 5th argument — null for a fixed-size target, where it's simply
  // unused (every other target's hitProbability ignores a 5th argument).
  function currentCustomDims() {
    if (!targetData || !targetData.custom) return null;
    return targetPicker.getShape();
  }

  // Regenerates everything a user-sizeable target's own dimension field(s)
  // drive: targetData's derived geometry (widthM/heightM/aspectRatio/
  // resultSvg — every other target gets these from its static JSON, these
  // two get them from here instead), and the result
  // illustration's underlying shape (re-parsed and re-appended the same
  // way loadCurrentTarget() does for a static -result.svg file, with a
  // fresh overlay group since the old root is discarded). Called once
  // right after a custom target's own data loads, and again on every edit
  // to its dimension field(s) — recompute() (called by the caller
  // immediately after) only ever redraws the overlay on top of whatever
  // this function just produced, it never touches geometry itself.
  function refreshCustomTargetArtwork() {
    if (!targetData || !targetData.custom) return;
    const dims = currentCustomDims();
    let geometry, resultSvgText;
    if (targetData.custom.shape === 'circle') {
      const diameterMm = mToMm(dims.diameterM);
      geometry = circleGongGeometry(dims.diameterM);
      resultSvgText = circleGongResultSvg(diameterMm);
    } else {
      const widthMm = mToMm(dims.widthM);
      const heightMm = mToMm(dims.heightM);
      geometry = rectPlateGeometry(dims.widthM, dims.heightM);
      resultSvgText = rectPlateResultSvg(widthMm, heightMm);
    }
    Object.assign(targetData, geometry);
    baseHalfExtent = computeBaseHalfExtent();

    clear(illustrationSvgContainer);
    illustrationSvgRoot = new DOMParser().parseFromString(resultSvgText, 'image/svg+xml').documentElement;
    illustrationSvgContainer.appendChild(illustrationSvgRoot);
    overlayGroup = svgEl('g', { id: 'overlay' });
    illustrationSvgRoot.appendChild(overlayGroup);
  }

  function loadCurrentTarget(resetZoom = true) {
    const id = currentTargetId;
    const generation = ++targetLoadGeneration;
    targetData = null;
    targetHitProbability = null;
    targetScoringBounds = null;
    overlayGroup = null;
    illustrationSvgRoot = null;
    baseHalfExtent = 0;
    if (resetZoom) {
      manualZoom = ZOOM_DEFAULT;
      zoomSlider.value = String(ZOOM_DEFAULT);
      zoomValueLabel.textContent = `${ZOOM_DEFAULT.toFixed(2)}×`;
      impactsToScale = true;
      impactsToScaleCheckbox.checked = true;
      setPanelState({ illustrationZoom: ZOOM_DEFAULT, impactsToScale: true });
    }
    clear(illustrationSvgContainer);

    Promise.all([
      loadTarget(id),
      loadTargetFunction(id),
      loadTargetScoringBounds(id)
    ]).then(([target, hitProbabilityFn, scoringBounds]) => {
      if (disposed || generation !== targetLoadGeneration) return;
      targetData = target;
      targetHitProbability = hitProbabilityFn;
      targetScoringBounds = scoringBounds;
      applyPowerFactorScores();
      powerFactorRow.style.display = targetData.zones[0] && targetData.zones[0].scoreMajor !== undefined ? '' : 'none';

      if (target.custom) {
        refreshCustomTargetArtwork();
        recompute();
        return;
      }

      return fetch(targetResultUrl(id)).then((res) => res.text()).then((svgText) => {
        if (disposed || generation !== targetLoadGeneration) return;
        baseHalfExtent = computeBaseHalfExtent();

        illustrationSvgRoot = new DOMParser().parseFromString(svgText, 'image/svg+xml').documentElement;
        illustrationSvgContainer.appendChild(illustrationSvgRoot);
        overlayGroup = svgEl('g', { id: 'overlay' });
        illustrationSvgRoot.appendChild(overlayGroup);

        recompute();
      });
    }).catch((err) => {
      if (disposed || generation !== targetLoadGeneration) return;
      // The target library failed to load (offline on first visit, a
      // missing/corrupt asset, ...) — leave the results column showing its
      // placeholder "—" state rather than a silently-stuck loading state.
      logDiagnostic('warn', `[catalog:targets] failed to load current target "${id}" (scoring-function illustration):`, err);
      targetPicker.showError();
    });
  }

  targetPicker.ready.then(() => {
    if (!disposed) selectTarget(currentTargetId, { resetZoom: false });
  });

  // Sample scatter for the illustration only — not used by the actual
  // probability computation, which is analytical. Genuinely random across
  // renders (the seed just keeps advancing across calls): recomputing
  // with the same inputs redraws a different scatter each time, not a
  // repeated pattern.
  let sampleSeed = 12345;
  function sampleRand() {
    sampleSeed = (sampleSeed * 1103515245 + 12345) & 0x7fffffff;
    return sampleSeed / 0x7fffffff;
  }
  function sampleGaussian() {
    return Math.sqrt(-2 * Math.log(sampleRand() || 1e-9)) * Math.cos(2 * Math.PI * sampleRand());
  }

  // Draws one 95% ellipse (sdX/sdY at offsetX/offsetY from point of aim)
  // in the given color; returns the ellipse's own center in SVG units plus
  // the <ellipse> element itself, for drawImpacts() and the mean-POI ring to reuse and
  // applyImpactColor() to restroke in place.
  function drawEllipse(pointOfAim, pxPerMeter, sdX, sdY, offsetX, offsetY, color) {
    const cx = pointOfAim.x + offsetX * pxPerMeter;
    const cy = pointOfAim.y - offsetY * pxPerMeter; // SVG y grows downward, drop is stored as "up positive"
    const ellipseEl = svgEl('ellipse', {
      cx: cx.toFixed(1), cy: cy.toFixed(1),
      rx: (sdX * ELLIPSE_95_FACTOR * pxPerMeter).toFixed(1), ry: (sdY * ELLIPSE_95_FACTOR * pxPerMeter).toFixed(1),
      fill: 'none', stroke: color, 'stroke-width': '1.6', 'stroke-dasharray': '5 4'
    });
    overlayGroup.appendChild(ellipseEl);
    return { cx, cy, el: ellipseEl };
  }

  // The sample-dot scatter, always drawn at the same true
  // sampleImpactColor regardless of scenario. Each dot is a
  // dark/white/fill trio (outer to inner) rather than a single circle, so
  // its edge holds up against any target background — see IMPACT_DOT_*_
  // RING_RATIO above.
  function drawImpacts(pxPerMeter, sdX, sdY, cx, cy, sampleImpactColor) {
    for (let i = 0; i < SAMPLE_IMPACT_COUNT; i++) {
      appendImpactDot(cx + sampleGaussian() * sdX * pxPerMeter, cy + sampleGaussian() * sdY * pxPerMeter, sampleImpactColor, false);
    }
  }

  function appendImpactDot(x, y, fillColor, keepColor) {
    const dark = svgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), fill: IMPACT_DOT_DARK_RING_COLOR, opacity: '0.85' });
    const white = svgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), fill: IMPACT_DOT_WHITE_RING_COLOR, opacity: '0.9' });
    const fill = svgEl('circle', { cx: x.toFixed(1), cy: y.toFixed(1), fill: fillColor, opacity: '0.92' });
    overlayGroup.appendChild(dark);
    overlayGroup.appendChild(white);
    overlayGroup.appendChild(fill);
    sampleCircles.push({ dark, white, fill, keepColor });
  }

  // Full auto: sample bursts, each with its own shared centre error, instability and climb direction, drawn
  // round by round (about SAMPLE_IMPACT_COUNT dots in all). First rounds in `firstColor`, the rest in the
  // user's impact color.
  function drawBurstImpacts(pointOfAim, pxPerMeter, result, laterColor, firstColor) {
    const { shared, instability, roundScatter, climbM, climbDirection, sharesCentre, rounds } = result;
    const bursts = Math.max(1, Math.round(SAMPLE_IMPACT_COUNT / rounds));
    for (let b = 0; b < bursts; b++) {
      const ax = result.first.offsetX + sampleGaussian() * shared.sdX;
      const ay = result.first.offsetY + sampleGaussian() * shared.sdY;
      const mx = sampleGaussian() * instability.sdX;
      const my = sampleGaussian() * instability.sdY;
      const angle = climbDirection === 'random' ? sampleRand() * 2 * Math.PI : Math.PI / 4;
      const dx = Math.cos(angle) * climbM;
      const dy = Math.sin(angle) * climbM;
      const place = (x, y, color, keep) => appendImpactDot(pointOfAim.x + x * pxPerMeter, pointOfAim.y - y * pxPerMeter, color, keep);
      const firstBase = sharesCentre ? { x: ax + mx, y: ay + my } : { x: ax, y: ay };
      place(firstBase.x + sampleGaussian() * roundScatter.first.sdX, firstBase.y + sampleGaussian() * roundScatter.first.sdY, firstColor, true);
      for (let r = 1; r < rounds; r++) {
        place(ax + mx + dx + sampleGaussian() * roundScatter.later.sdX, ay + my + dy + sampleGaussian() * roundScatter.later.sdY, laterColor, false);
      }
    }
  }

  // Appends one marker shape (the point-of-aim cross, the mean-POI ring)
  // three times over: a wide dark stroke, a narrower white one on top, then
  // the mark's own color — so it reads as the mark ringed by a white and
  // then a dark border, the same dual edge the sample impacts carry (see
  // IMPACT_DOT_*_RING_COLOR above). Keeps both marks prominent against any
  // target background and on top of a dense sample scatter. Square caps let
  // each layer wrap around the next one's line ends too, not just its
  // sides.
  function appendHaloed(tag, attrs, color) {
    const layers = [
      [IMPACT_DOT_DARK_RING_COLOR, MARKER_STROKE_WIDTH + 4 * MARKER_EDGE_WIDTH],
      [IMPACT_DOT_WHITE_RING_COLOR, MARKER_STROKE_WIDTH + 2 * MARKER_EDGE_WIDTH],
      [color, MARKER_STROKE_WIDTH]
    ];
    for (const [stroke, width] of layers) {
      overlayGroup.appendChild(svgEl(tag, { ...attrs, stroke, 'stroke-width': String(width), 'stroke-linecap': 'square' }));
    }
  }

  function renderIllustration(scenarioResult) {
    if (!targetData || !overlayGroup || !illustrationSvgRoot) return;
    clear(overlayGroup);
    sampleCircles = [];
    const { pointOfAim, pxPerMeter } = targetData.resultSvg;

    // Read fresh every render rather than once at module load — see
    // cssVar()'s own comment above.
    // The user's own pick (Settings, hit-probability-prefs.js), not a
    // theme token — see IMPACT_DOT_*_RING_COLOR above for why every choice
    // still reads fine regardless of target or theme.
    const sampleImpactColor = getImpactColorHex();
    const conditionsErrorColor = cssVar('--conditions-error');
    const ownPrecisionErrorColor = cssVar('--own-precision-error');

    let meanPoi;
    if (currentScenario === 'fullAuto') {
      // The first round's own ellipse, the later rounds' ellipse (offset by the climb), and sample bursts.
      drawEllipse(pointOfAim, pxPerMeter, scenarioResult.first.sdX, scenarioResult.first.sdY, scenarioResult.first.offsetX, scenarioResult.first.offsetY, ownPrecisionErrorColor);
      sampleEllipseEl = drawEllipse(pointOfAim, pxPerMeter, scenarioResult.later.sdX, scenarioResult.later.sdY, scenarioResult.later.offsetX, scenarioResult.later.offsetY, sampleImpactColor).el;
      drawBurstImpacts(pointOfAim, pxPerMeter, scenarioResult, sampleImpactColor, ownPrecisionErrorColor);
      meanPoi = {
        cx: pointOfAim.x + scenarioResult.meanImpact.offsetX * pxPerMeter,
        cy: pointOfAim.y - scenarioResult.meanImpact.offsetY * pxPerMeter
      };
    } else if (currentScenario === 'spotterCorrected') {
      const { sighting, corrected } = scenarioResult;
      // Conditions-error and own-precision-error ellipses isolate the two
      // halves of the sighting shot's combined dispersion — both centered
      // on point of aim (their own contribution to the systematic offset
      // is, by construction, unknown-direction noise, so its expectation
      // is zero), outline only, no sample dots.
      drawEllipse(pointOfAim, pxPerMeter, sighting.conditionSdX, sighting.conditionSdY, 0, 0, conditionsErrorColor);
      drawEllipse(pointOfAim, pxPerMeter, sighting.ownSdX, sighting.ownSdY, 0, 0, ownPrecisionErrorColor);
      // The corrected shot's own ellipse + sample impacts — same
      // presentation as Single Shot's.
      const { cx, cy, el: ellipseEl } = drawEllipse(pointOfAim, pxPerMeter, corrected.sdX, corrected.sdY, corrected.offsetX, corrected.offsetY, sampleImpactColor);
      sampleEllipseEl = ellipseEl;
      drawImpacts(pxPerMeter, corrected.sdX, corrected.sdY, cx, cy, sampleImpactColor);
      meanPoi = { cx, cy };
    } else {
      const { cx, cy, el: ellipseEl } = drawEllipse(pointOfAim, pxPerMeter, scenarioResult.sdX, scenarioResult.sdY, scenarioResult.offsetX, scenarioResult.offsetY, sampleImpactColor);
      sampleEllipseEl = ellipseEl;
      drawImpacts(pxPerMeter, scenarioResult.sdX, scenarioResult.sdY, cx, cy, sampleImpactColor);
      meanPoi = { cx, cy };
    }

    // Both marks drawn last (after the ellipses and sample-impact dots) so
    // they stay on top of a dense scatter instead of getting buried under
    // it. The cross is one path for both arms, so each band layer outlines
    // the cross as a whole instead of one arm's band painting over the
    // other arm's core. The mean-POI ring goes on top of the cross: it's
    // the result being shown, and usually sits right around point of aim.
    const ax = pointOfAim.x, ay = pointOfAim.y, h = POA_CROSS_HALF_LENGTH;
    appendHaloed('path', { d: `M ${ax - h} ${ay} H ${ax + h} M ${ax} ${ay - h} V ${ay + h}`, fill: 'none' }, POA_MARK_COLOR);
    appendHaloed('circle', { cx: meanPoi.cx.toFixed(1), cy: meanPoi.cy.toFixed(1), r: String(MEAN_POI_RING_RADIUS), fill: 'none' }, MEAN_POI_MARK_COLOR);

    applyZoom();
  }

  // Applies the current manual zoom to the fixed 1x-fit extent and writes
  // the resulting (always square) viewBox — centered on the target's own
  // point of aim (its "zero"), regardless of zoom level, so zooming in/out
  // never shifts what the image is centered on. Also resizes the sample
  // dots in place: with "Impacts to scale" on, they're drawn at their true
  // real-world diameter and so naturally grow/shrink with the viewBox like
  // everything else; with it off, their SVG-unit size is divided by the
  // current zoom so their *on-screen* size stays constant, matching
  // whatever it was at 1x. Called after every renderIllustration() and
  // directly from the zoom slider / "Impacts to scale" checkbox, neither
  // of which should ever redraw the random sample scatter itself.
  function applyZoom() {
    if (!targetData || !illustrationSvgRoot) return;
    const { pointOfAim } = targetData.resultSvg;
    const halfExtent = baseHalfExtent / manualZoom;
    illustrationSvgRoot.setAttribute(
      'viewBox',
      `${(pointOfAim.x - halfExtent).toFixed(1)} ${(pointOfAim.y - halfExtent).toFixed(1)} ${(halfExtent * 2).toFixed(1)} ${(halfExtent * 2).toFixed(1)}`
    );

    const dotDiameter = impactsToScale ? SAMPLE_IMPACT_DIAMETER_MM : SAMPLE_IMPACT_DIAMETER_MM / manualZoom;
    const dotRadius = dotDiameter / 2;
    const fillRadius = dotRadius.toFixed(2);
    const whiteRadius = (dotRadius * IMPACT_DOT_WHITE_RING_RATIO).toFixed(2);
    const darkRadius = (dotRadius * IMPACT_DOT_DARK_RING_RATIO).toFixed(2);
    for (const { dark, white, fill } of sampleCircles) {
      dark.setAttribute('r', darkRadius);
      white.setAttribute('r', whiteRadius);
      fill.setAttribute('r', fillRadius);
    }
  }

  // Recolors the already-drawn impact dots/ellipse and legend swatches in
  // place when the user picks a different impact color in Settings —
  // deliberately not a full renderIllustration() call, which would also
  // reseed a brand-new random scatter (see sampleGaussian()'s own comment);
  // switching colors shouldn't shuffle the illustrated shot group. Also
  // called once at mount so the legend swatches show the right color
  // before the first compute happens.
  function applyImpactColor() {
    const hex = getImpactColorHex();
    legendEllipseSwatch.style.setProperty('--hp-impact-color', hex);
    legendImpactsSwatch.style.setProperty('--hp-impact-color', hex);
    for (const { fill, keepColor } of sampleCircles) if (!keepColor) fill.setAttribute('fill', hex);
    if (sampleEllipseEl) sampleEllipseEl.setAttribute('stroke', hex);
  }
  applyImpactColor();
  const unsubscribeImpactColor = onImpactColorChange(applyImpactColor);

  // Exports the currently-shown illustration standalone, preserving the
  // target's real-world scale: the live <svg>'s own viewBox and sample
  // dots already show exactly the current zoom/"Impacts to scale" state
  // (applyZoom() keeps both current — see there), so cloning it as-is
  // carries that over unchanged, dot-size ratio included when "Impacts to
  // scale" is off. The only thing this adds is explicit width/height in
  // millimeters (derived from the target's pxPerMeter, its only
  // real-world scale reference), so the target itself always renders at
  // the same physical size in any two exports of it, whatever zoom level
  // each was taken at.
  function exportTargetIllustration() {
    const original = illustrationSvgContainer.querySelector('svg');
    if (!original || !targetData) return;
    const viewBox = original.getAttribute('viewBox');
    if (!viewBox) return;
    const [, , vbWidth, vbHeight] = viewBox.split(/\s+/).map(Number);
    const mmPerUnit = 1000 / targetData.resultSvg.pxPerMeter;

    const svg = original.cloneNode(true);
    svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    svg.setAttribute('width', `${(vbWidth * mmPerUnit).toFixed(2)}mm`);
    svg.setAttribute('height', `${(vbHeight * mmPerUnit).toFixed(2)}mm`);

    const xml = new XMLSerializer().serializeToString(svg);
    downloadFile('hit-probability.svg', `<?xml version="1.0" encoding="UTF-8" standalone="no"?>\n${xml}`, 'image/svg+xml;charset=utf-8');
  }

  const CONTRIB_KEY_MAP = {
    muzzleVelocity: 'hitProbability.contribMuzzleVelocity', benchPrecision: 'hitProbability.contribBenchPrecision',
    sights: 'hitProbability.contribSights',
    shooterSkill: 'hitProbability.contribShooterSkill', combinedPrecision: 'hitProbability.contribCombinedPrecision',
    distanceEstimation: 'hitProbability.contribDistanceEstimation', temperatureEstimation: 'hitProbability.contribTemperatureEstimation',
    pressureEstimation: 'hitProbability.contribPressureEstimation', windEstimation: 'hitProbability.contribWindEstimation',
    movingTarget: 'hitProbability.contribMovingTarget', spotterEye: 'hitProbability.contribSpotterEye',
    fullAutoRoundScatter: 'hitProbability.contribFullAutoRoundScatter', fullAutoInstability: 'hitProbability.contribFullAutoInstability'
  };

  // Fills one result section (primaryResult or secondaryResult — see
  // buildResultSection()) with a given shot's own zones/contributions.
  function renderZones(section, zones, contributions) {
    clear(section.zoneBars);
    const total = zones.reduce((sum, z) => sum + z.probability, 0);
    const rows = [...zones, { zoneId: '__miss', probability: Math.max(0, 1 - total) }];
    for (const zone of rows) {
      const pct = fractionToPercent(zone.probability);
      const zoneDef = targetData ? targetData.zones.find((zd) => zd.id === zone.zoneId) : null;
      const nameKey = zone.zoneId === '__miss' ? 'hitProbability.zoneMiss' : (zoneDef ? zoneDef.nameKey : zone.zoneId);
      section.zoneBars.appendChild(el('div', { class: 'zone-bar-row' }, [
        el('span', { i18n: nameKey }),
        el('div', { class: 'zone-bar-track' }, [el('div', { class: 'zone-bar-fill' + (zone.zoneId === '__miss' ? ' miss' : ''), style: `width:${pct.toFixed(1)}%` })]),
        el('span', { text: `${pct.toFixed(1)}%` })
      ]));
    }

    const bestScore = targetData ? Math.max(...targetData.zones.map((z) => z.score)) : 0;
    const expectedScore = zones.reduce((sum, z) => {
      const zoneDef = targetData.zones.find((zd) => zd.id === z.zoneId);
      return sum + (zoneDef ? zoneDef.score * z.probability : 0);
    }, 0);
    const scoreOfMax = bestScore > 0 ? fractionToPercent(expectedScore / bestScore) : 0;
    section.scoreOfMaxValue.querySelector('.value').textContent = `${scoreOfMax.toFixed(1)}%`;

    renderContributions(section, contributions);
  }

  // Full auto's per-zone result: the expected number of hits in each zone over the whole burst (the bar is the
  // zone's share of the burst's rounds), and the score as a share of the best a burst of this length could score.
  function renderBurstZones(section, zones, rounds, contributions) {
    clear(section.zoneBars);
    const missed = Math.max(0, rounds - zones.reduce((sum, z) => sum + z.hits, 0));
    for (const zone of [...zones, { zoneId: '__miss', hits: missed }]) {
      const zoneDef = targetData.zones.find((zd) => zd.id === zone.zoneId);
      const nameKey = zone.zoneId === '__miss' ? 'hitProbability.zoneMiss' : (zoneDef ? zoneDef.nameKey : zone.zoneId);
      section.zoneBars.appendChild(el('div', { class: 'zone-bar-row' }, [
        el('span', { i18n: nameKey }),
        el('div', { class: 'zone-bar-track' }, [el('div', { class: 'zone-bar-fill' + (zone.zoneId === '__miss' ? ' miss' : ''), style: `width:${fractionToPercent(zone.hits / rounds).toFixed(1)}%` })]),
        el('span', { text: zone.hits.toFixed(2) })
      ]));
    }
    const bestScore = Math.max(...targetData.zones.map((z) => z.score));
    const expectedScore = zones.reduce((sum, z) => sum + targetData.zones.find((zd) => zd.id === z.zoneId).score * z.hits, 0);
    section.scoreOfMaxValue.querySelector('.value').textContent = `${(bestScore > 0 ? fractionToPercent(expectedScore / (bestScore * rounds)) : 0).toFixed(1)}%`;
    renderContributions(section, contributions);
  }

  function renderContributions(section, contributions) {
    clear(section.contributionBody);
    const varX = contributions.reduce((s, c) => s + c.x * c.x, 0) || 1;
    const varY = contributions.reduce((s, c) => s + c.y * c.y, 0) || 1;
    const aspect = targetData ? targetData.aspectRatio : 1;
    for (const c of contributions) {
      const hPct = fractionToPercent(c.x * c.x / varX);
      const vPct = fractionToPercent(c.y * c.y / varY);
      // The spec calls for a "total" contribution "estimated from total
      // (simply by factoring in the target's aspect ratio)" without a
      // precise formula. This is a first-pass interpretation (an
      // aspect-weighted blend of the two per-axis percentages) — not yet
      // confirmed, flag for review.
      const totalPct = (hPct + vPct * aspect) / (1 + aspect);
      section.contributionBody.appendChild(el('tr', {}, [
        el('td', { i18n: CONTRIB_KEY_MAP[c.id] || c.id }),
        el('td', { text: c.x > 0 ? `${hPct.toFixed(0)}%` : '—' }),
        el('td', { text: c.y > 0 ? `${vPct.toFixed(0)}%` : '—' }),
        el('td', { text: `${totalPct.toFixed(0)}%` })
      ]));
    }
  }

  // The burst the Full auto inputs describe, with the hints that depend on it refreshed -- done before the target
  // has loaded too, so the hints are right as soon as the inputs are. Null while a custom value is not a number.
  function resolveFullAuto() {
    const inputs = fullAuto.getValues();
    if (inputs.patternKey === FULL_AUTO_CUSTOM_PATTERN_KEY && !inputs.custom) return null;
    const positionKey = precisionInputs.getPositionKey();
    const pattern = resolveBurstDispersion({ ...inputs, positionKey });
    const rounds = burstRounds(effectivePatternKey(inputs.patternKey, inputs.lastPatternKey), inputs.burstLengthKey);
    fullAuto.showResolved({ rounds, position: pattern.position, positionKey, mounted: pattern.mounted });
    return { pattern, rounds, climbDirection: pattern.climbDirection };
  }

  function recompute() {
    const fullAutoBurst = currentScenario === 'fullAuto' ? resolveFullAuto() : null;
    if (!targetHitProbability || !targetData) return;

    const nominalState = {
      ...cartridge.getValues(),
      ...rifle.getValues(),
      ...atmosphere.getValues(),
      // Spin drift deliberately excluded here (spinDriftMode left unset,
      // so resolveSpinDriftMode() in spin-drift.js always resolves to
      // 'off', regardless of the Settings choice) — Hit Probability's own
      // dispersion model doesn't factor it in, and this is also what
      // keeps its Monte Carlo loop off the more expensive 4-DOF stepper
      // even when the user has that mode selected elsewhere.
      windSpeed: 0, windAngleRad: Math.PI / 2
    };

    const ownErrors = {
      muzzleVelocitySD: muzzleVelocitySDField.getEngineValue(),
      ...precisionInputs.getValues()
    };

    const conditionErrors = {
      distanceMedianError: distanceMedianErrorField.getEngineValue(),
      tempMedianErrorC: tempMedianErrorField.getEngineValue(),
      pressureMedianErrorPa: pressureMedianErrorField.getEngineValue(),
      windMedianErrorMs: windMedianErrorField.getEngineValue(),
      movingTarget: movingTargetToggle.checked
        ? { speedMs: movingTargetSpeedField.getEngineValue(), speedMedianError: movingTargetSpeedErrorField.getEngineValue() }
        : { speedMs: 0, speedMedianError: 0 }
    };

    const targetRange = targetRangeField.getEngineValue();
    const battleZeroRange = battleZeroToggle.checked ? battleZeroField.getEngineValue() : null;
    const aimOffsetXM = aimOffsetXField.getEngineValue();
    const aimOffsetYM = aimOffsetYField.getEngineValue();

    if (currentScenario === 'fullAuto') {
      if (!fullAutoBurst) return; // a custom value is not a number yet
      const { pattern, rounds, climbDirection } = fullAutoBurst;

      const dims = currentCustomDims();
      let result;
      try {
        result = computeFullAuto({
          nominalState, targetRange, battleZeroRange, aimOffsetXM, aimOffsetYM,
          muzzleVelocitySD: ownErrors.muzzleVelocitySD, conditionErrors,
          pattern, rounds, climbDirection,
          zoneProbabilities: (sdX, sdY, offsetX, offsetY) => targetHitProbability(sdX, sdY, offsetX, offsetY, dims),
          targetBounds: targetBoundsAboutAim(targetData, targetScoringBounds)
        });
      } catch {
        return; // leave the last good state showing, same posture as trajectory-view.js
      }

      setTotalProbability(result.atLeast[1]);
      renderBurstZones(primaryResult, result.zoneHits, result.rounds, result.contributions);
      renderHitCounts(result);
      renderIllustration(result);
    } else if (currentScenario === 'spotterCorrected') {
      let result;
      try {
        result = computeSpotterCorrected({
          nominalState, targetRange, battleZeroRange, aimOffsetXM, aimOffsetYM,
          ownErrors, conditionErrors,
          sightingShotCount: sightingShotCountField.getEngineValue(),
          spotterMeasureRad: spotterMeasureField.getEngineValue()
        });
      } catch {
        return; // leave the last good state showing, same posture as trajectory-view.js
      }

      const dims = currentCustomDims();
      const sightingZones = targetHitProbability(result.sighting.sdX, result.sighting.sdY, result.sighting.offsetX, result.sighting.offsetY, dims);
      const correctedZones = targetHitProbability(result.corrected.sdX, result.corrected.sdY, result.corrected.offsetX, result.corrected.offsetY, dims);
      const sightingTotal = sightingZones.reduce((sum, z) => sum + z.probability, 0);
      const correctedTotal = correctedZones.reduce((sum, z) => sum + z.probability, 0);
      // At least one hit across all N sighting shots + the corrected shot,
      // treating each sighting shot as an independent draw from the same
      // distribution.
      const combinedTotal = 1 - (1 - sightingTotal) ** result.sightingShotCount * (1 - correctedTotal);

      setTotalProbability(combinedTotal);
      renderZones(primaryResult, sightingZones, result.sighting.contributions);
      renderZones(secondaryResult, correctedZones, result.corrected.contributions);
      renderIllustration(result);
    } else {
      let result;
      try {
        result = computeSingleShot({
          nominalState, targetRange, battleZeroRange, aimOffsetXM, aimOffsetYM,
          ownErrors, conditionErrors
        });
      } catch {
        return; // leave the last good state showing, same posture as trajectory-view.js
      }

      const zones = targetHitProbability(result.sdX, result.sdY, result.offsetX, result.offsetY, currentCustomDims());
      const total = zones.reduce((sum, z) => sum + z.probability, 0);

      setTotalProbability(total);
      renderZones(primaryResult, zones, result.contributions);
      renderIllustration(result);
    }
  }

  // The hit-count card of a burst: its expected number of hits, and the probability of k or more.
  const HIT_COUNT_ROWS = [1, 2, 3, 5, 10, 20];
  function renderHitCounts(result) {
    expectedHitsValue.textContent = result.expectedHits.toFixed(2);
    clear(hitCountBody);
    for (const k of HIT_COUNT_ROWS) {
      if (k >= result.atLeast.length) break;
      hitCountBody.appendChild(el('tr', {}, [
        applyI18nText(el('td'), 'hitProbability.hitCountAtLeast', { count: k }),
        el('td', { text: `${fractionToPercent(result.atLeast[k]).toFixed(1)}%` })
      ]));
    }
  }

  function setTotalProbability(total) {
    clear(totalProbabilityValue);
    totalProbabilityValue.appendChild(document.createTextNode(`${fractionToPercent(total).toFixed(1)}%`));
  }

  // Toggles every scenario-specific input and output between what Single
  // Shot and Spotter-corrected each need — called once at mount and again
  // on every scenario change.
  function applyScenarioVisibility() {
    const isSpotter = currentScenario === 'spotterCorrected';
    const isFullAuto = currentScenario === 'fullAuto';
    sightingShotCountField.node.style.display = isSpotter ? '' : 'none';
    spotterMeasureField.node.style.display = isSpotter ? '' : 'none';
    fullAuto.node.style.display = isFullAuto ? '' : 'none';
    fullAutoParametersHint.style.display = isFullAuto ? '' : 'none';
    precisionInputs.setPositionAlone(isFullAuto);
    hitCountCard.style.display = isFullAuto ? '' : 'none';
    applyI18nText(totalProbabilityLabel, isFullAuto ? 'hitProbability.totalProbabilityLabelBurst' : 'hitProbability.totalProbabilityLabel');
    applyI18nText(legendEllipseLabel, isFullAuto ? 'hitProbability.legendLaterRounds' : 'hitProbability.legendEllipse');
    legendFirstRoundItem.style.display = isFullAuto ? '' : 'none';
    applyI18nText(primaryResult.perZoneHeading, isSpotter ? 'hitProbability.perZoneHeadingSighting' : (isFullAuto ? 'hitProbability.perZoneHeadingBurst' : 'hitProbability.perZoneHeading'));
    applyI18nText(primaryResult.contributionHeading, isSpotter ? 'hitProbability.contributionHeadingSighting' : (isFullAuto ? 'hitProbability.contributionHeadingLaterRounds' : 'hitProbability.contributionHeading'));
    secondaryResult.perZoneCard.style.display = isSpotter ? '' : 'none';
    secondaryResult.contributionCard.style.display = isSpotter ? '' : 'none';
    if (isSpotter) {
      applyI18nText(secondaryResult.perZoneHeading, 'hitProbability.perZoneHeadingCorrected');
      applyI18nText(secondaryResult.contributionHeading, 'hitProbability.contributionHeadingCorrected');
    }
    legendConditionsItem.style.display = isSpotter ? '' : 'none';
    legendOwnPrecisionItem.style.display = isSpotter ? '' : 'none';
  }
  applyScenarioVisibility();
  if (currentScenario === 'fullAuto') resolveFullAuto();

  return () => {
    disposed = true;
    if (typicalStatusTimer !== null) clearTimeout(typicalStatusTimer);
    unsubscribeImpactColor();
  };
}
