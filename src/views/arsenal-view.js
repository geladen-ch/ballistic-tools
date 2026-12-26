import { el, clear } from '../dom.js';
import { t } from '../i18n.js';
import {
  loadUserBullets, saveUserBullet, deleteUserBullet, findUserBulletByName, markUserBulletsSaved, importUserBullet,
  loadUserRifles, saveUserRifle, deleteUserRifle, findUserRifleByName, markUserRiflesSaved, importUserRifle,
  loadUserScopes, saveUserScope, deleteUserScope, findUserScopeByName, importUserScope, markUserScopesSaved,
  generateUserId
} from '../user-library.js';
import { loadCaliberDesignations, designationFor, caliberMmLabel, loadBullet } from '../bullets.js';
import { kgToGrain, mToMm, mmToM } from '../quantity.js';
import { displayChoice } from '../display-units.js';
import { takePendingBulletPrefill, takePendingRiflePrefill, takePendingCartridgeActivation } from '../arsenal-prefill.js';
import { loadRifleState, saveRifleState } from '../shot-state.js';
import { registerArsenalDoneHandler } from '../guns-nav.js';
import { openEditForm, closeEditForm } from '../edit-form-nav.js';
import { bulletForm } from '../ui/arsenal/bullet-form.js';
import { rifleForm } from '../ui/arsenal/rifle-form.js';
import { cartridgeForm } from '../ui/arsenal/cartridge-form.js';
import { stabilityIndicator } from '../ui/stability-indicator.js';
import { getSpinDriftMode } from '../spin-drift-prefs.js';
import { isZeroForSpinDriftEnabled } from '../zero-spin-drift-prefs.js';
import { exportDialog } from '../ui/arsenal/export-dialog.js';
import { importDialog } from '../ui/arsenal/import-dialog.js';
import {
  buildExportPayload, serializeExport, collectRifleBulletIds, parseImportPayload, planImportBatch, exportBundle, isLegacyReticleFile,
  exportSizes, MAX_FILE_BYTES, NEAR_FILE_LIMIT
} from '../arsenal-export.js';
import {
  getComparisonSelection, isSelectedForComparison, canAddToComparison,
  addToComparison, removeFromComparison, removeRifleFromComparison
} from '../comparison-state.js';
import { getPool } from '../pool.js';
import { resolveZeroDonorBallistics } from '../zero-donor.js';
import { atmosphereSection } from '../ui/sections/atmosphere-section.js';
import { unitField } from '../ui/unit-field.js';
import { zoomRangeSlider } from '../ui/zoom-range-slider.js';
import { chartColumnSelect as buildChartColumnSelect, lineOfSightSeries, lineOfSightLegendItem } from '../ui/chart-column-select.js';
import { COLUMNS, CHART_POINTS_TARGET, MIN_ZOOM_WINDOW_M, CHART_DENSE_RANGE_STEP_M, resampleChartPoints, thinChartLabels } from '../trajectory-columns.js';
import { siToDisplay, unitChoice, FIELD_BOUNDS, CLICK_UNITS, clickValueInUnit } from '../units.js';
import { getUnit } from '../prefs.js';
import { LineChart } from '../vendor/chartist/index.js';
import { downloadButton } from '../ui/download-button.js';
import { exportChartSvg } from '../chart-svg-export.js';
import { downloadFile } from '../download.js';
import { disambiguateByName } from '../sync/disambiguate-by-name.js';
import { isoDateTime } from '../ui/iso-date.js';
import { clickSettingsFromRifleRecord } from '../units.js';
import {
  loadUserReticles, deleteUserReticle, getUserReticle, saveUserReticle, importUserReticle, markUserReticlesSaved
} from '../reticle-library.js';
import { loadBuiltInReticles } from '../reticles.js';
import { loadBuiltInScopes } from '../scopes.js';
import { opticLabel, isUsableScope, isVariableScope } from '../scope-record.js';
import { hasUnsavedReticleChanges, getReticleTarget, startNewReticle, openReticle, setReticleReturnToArsenal } from '../reticle-designer-state.js';
import { takePendingArsenalTab } from '../arsenal-prefill.js';
import { scopeForm } from '../ui/arsenal/scope-form.js';
import { legacyReticleForm } from '../ui/arsenal/legacy-reticle-form.js';
import { showDialog } from '../ui/app-dialog.js';
import { loadReticleFile, checkReticleRecords } from '../reticle/svg-import/client.js';
import { reticleRecordFromLegacy, scopeRecordFromLegacy } from '../reticle/legacy-file.js';
import { formatBytes } from '../format-bytes.js';
import { reticleThumbnail } from '../ui/reticle-thumbnail.js';
import { encodeReticleRecord, decodeReticleRecord } from '../reticle/reticle-record.js';
import { proposeCloneName, cloneRifleRecord, cloneCartridgeRecord } from '../arsenal-clone.js';
import { showCloneDialog } from '../ui/arsenal/clone-dialog.js';

function cloneNameFormat(name, n) {
  return t('arsenal.cloneName', { name, n });
}

const ALL_VALUE = '__all__';

function downloadJsonFile(filename, text) {
  downloadFile(filename, text, 'application/json');
}

// Filenames are cosmetic only (the file's own `format`/contents are what
// actually matter on re-import) — just enough sanitizing that a bullet's
// or rifle's freely-typed name can't produce a broken/surprising filename.
function sanitizeFilename(name) {
  return name.replace(/[^a-z0-9]+/gi, '-').replace(/^-+|-+$/g, '').toLowerCase() || 'arsenal';
}

// The Arsenal's three tabs, in tab-bar order. Scopes holds the user's
// scopes and the reticles they come with.
const ARSENAL_TABS = [
  { key: 'rifles', labelKey: 'arsenal.tabRifles' },
  { key: 'bullets', labelKey: 'arsenal.tabBullets' },
  { key: 'scopes', labelKey: 'arsenal.tabScopes' }
];

// Whichever tab was last open — page-lifetime only (not persisted), so
// leaving Guns and coming back lands on the same tab within a session.
// A pending prefill/activation overrides it with the tab its form lives on.
let lastArsenalTab = 'rifles';

// The tabs the caliber/manufacturer filter card appears on — see
// selectTab().
const FILTERED_TABS = ['rifles', 'bullets'];

export function resetArsenalTabForTests() {
  lastArsenalTab = 'rifles';
}

export function mount(container) {
  clear(container);

  // Consumed exactly once, right here — see arsenal-prefill.js.
  const pendingBulletPrefill = takePendingBulletPrefill();
  const pendingRiflePrefill = takePendingRiflePrefill();
  const pendingCartridgeActivation = takePendingCartridgeActivation();
  // The one add/edit form — bullet, rifle, cartridge or scope — that is
  // open, or null while the lists are showing. See openForm().
  let openedForm = null;

  // The rifle currently shown in the "Active rifle" pane, and which of
  // its cartridges is currently pointed at — page-local (not persisted)
  // staging, mirroring locations-view.js's own treatment of "whichever
  // location is current." Nothing here reaches shot-state.js's shared
  // cookie until Done is actually pressed (see commitActiveRifleOnDone()
  // below) — activating a rifle here only ever changes what this page
  // shows, same as locations-view.js's activateLocation().
  //
  // Seeded from shot-state.js's *persisted* rifle pointer so the pane
  // opens already showing whatever's actually running — but only when
  // that pointer resolves to one of the user's own Arsenal rifles; a
  // built-in-library selection or a fully manual entry both look the
  // same from here (neither is "in the Arsenal"), so both start out as
  // activeRifleId: null, the "manually defined" pane state.
  const initialRifleState = loadRifleState();
  const initialActiveRifle = initialRifleState && initialRifleState.library
    ? loadUserRifles().find((r) => r.id === initialRifleState.library.rifleId)
    : null;
  let activeRifleId = initialActiveRifle ? initialActiveRifle.id : null;
  let activeCartridgeId = initialActiveRifle
    ? (initialActiveRifle.cartridges.some((c) => c.id === initialRifleState.library.cartridgeId)
      ? initialRifleState.library.cartridgeId
      : (initialActiveRifle.cartridges[0] ? initialActiveRifle.cartridges[0].id : null))
    : null;

  // Whether the "Save Library" selection panel is currently open — the
  // one place a user picks *which* bullets/rifles to bundle into one
  // export; every other export (a single row's own "Save to file") just
  // exports that one item (plus, for a rifle, the bullets its cartridges
  // reference) directly, no picker needed.
  // false, or the groups the open panel offers (export-dialog.js).
  let exportDialogState = false;
  // Set once a picked file has been read and parsed (see the hidden
  // fileInput below) — { bullets, rifles } as found in the file, or null
  // while nothing's been picked / after Cancel or a completed import.
  let importState = null;
  let importErrorKey = null; // set instead of importState when the picked file fails to parse
  let importSummary = null; // { saved, skipped } shown once, right after a completed import
  let importSummaryText = null; // or a message of its own (a reticle file added), likewise once

  let designations = [];

  const bulletsListEl = el('div');
  const activeRifleListEl = el('div');
  // The whole "Active rifle" card, heading included — activating a rifle
  // scrolls to *this*, not just activeRifleListEl's own first child, so
  // the heading itself is what lands at the top of the viewport (see
  // scrollActiveRifleIntoView()), not scrolled just out of view above it.
  const activeRifleCard = el('div', { class: 'card arsenal-active-rifle' }, [
    el('h2', { i18n: 'arsenal.activeRifleHeading' }),
    activeRifleListEl
  ]);
  const riflesListEl = el('div');
  // Where the page scrolls back to once an item's form closes (see
  // openForm()): its row, as last rendered, by id.
  const bulletRows = new Map();
  const cartridgeRows = new Map();
  const scopeRows = new Map();
  let cartridgeAddButton = null;

  // Single stable instances, re-appended (never recreated) by
  // renderBullets()/renderRifles()/renderScopes() below.
  const bulletAddButton = el('button', { id: 'arsenal-add-bullet', i18n: 'arsenal.addBulletButton' });
  bulletAddButton.addEventListener('click', () => openBulletForm(null));
  const rifleAddButton = el('button', { id: 'arsenal-add-rifle', i18n: 'arsenal.addRifleButton' });
  rifleAddButton.addEventListener('click', () => openRifleForm(null));
  const scopeAddButton = el('button', { id: 'arsenal-add-scope', i18n: 'arsenal.addScopeButton' });
  scopeAddButton.addEventListener('click', () => openScopeForm(null));

  // The view is two pages, one of them hidden: the lists, and the form
  // open over them. The lists stay rendered underneath, so closing a form
  // brings them back as they were. (listPage itself is built at the end of
  // mount(), from everything in it.)
  const formPage = el('div', { id: 'arsenal-form-page' });
  formPage.style.display = 'none';

  // Shows `form` (one of ui/arsenal/*-form.js) alone on the page under
  // `heading`, with Confirm/Cancel in the navigation bar (edit-form-nav.js).
  // `prefilled`: it opens holding values that aren't stored yet, so it has
  // something to lose from the start. `cancelTarget()`: what to scroll to
  // when it is cancelled. A form's own onSave closes it, through
  // closeForm().
  function openForm(form, { heading, prefilled = false, cancelTarget }) {
    openedForm = form;
    clear(formPage);
    formPage.appendChild(el('div', { class: 'edit-form-header' }, [el('h1', { text: heading })]));
    formPage.appendChild(form.node);
    listPage.style.display = 'none';
    formPage.style.display = '';
    openEditForm({
      onConfirm: () => form.trySave(),
      onCancel: () => {
        if ((prefilled || form.isDirty()) && !confirm(t('arsenal.confirmDiscardChanges'))) return;
        closeForm(cancelTarget());
      }
    });
    globalThis.window?.scrollTo?.(0, 0);
  }

  // Back to the lists, at `target`. At once rather than smoothly: they
  // were not on screen, so there is nowhere to scroll from.
  function closeForm(target) {
    openedForm = null;
    closeEditForm();
    clear(formPage);
    formPage.style.display = 'none';
    listPage.style.display = '';
    if (redrawComparisonChart) redrawComparisonChart();
    if (target) target.scrollIntoView({ block: target === activeRifleCard ? 'start' : 'center' });
  }

  const exportDialogArea = el('div');
  const importArea = el('div');
  const importErrorArea = el('p', { class: 'hint warning' });
  importErrorArea.style.display = 'none';
  const importSummaryArea = el('p', { class: 'hint' });
  importSummaryArea.style.display = 'none';

  // "For comparison" summary (up to two rifle+cartridge configs marked
  // from the rifle list below) and the "Comparison" section itself, which
  // only ever renders real content once exactly two are selected — see
  // renderComparisonSummary()/renderComparisonSection() further down.
  const comparisonSummaryEl = el('div');
  const comparisonSectionEl = el('div', { id: 'comparison-section' });

  function bulletCaliberLabel(bullet) {
    return designations.length ? designationFor(bullet.caliberM, designations) : caliberMmLabel(bullet.caliberM);
  }

  // === Caliber/manufacturer filters, shared by the rifle and bullet lists ===
  //
  // A rifle has no caliber of its own — it's derived from whichever
  // bullets its cartridges point at. A rifle with no cartridges, or whose
  // cartridges don't resolve to a known user bullet, contributes no
  // caliber and so only ever shows up under "All calibers".
  function rifleDesignations(rifle, userBullets) {
    const calibers = new Set();
    for (const cartridge of rifle.cartridges) {
      const bullet = userBullets.find((b) => b.id === cartridge.bulletId);
      if (bullet) calibers.add(bulletCaliberLabel(bullet));
    }
    return calibers;
  }

  // A rifle has no manufacturer of its own either — same derivation as
  // rifleDesignations() above, just collecting each cartridge's bullet's
  // manufacturer instead of its caliber. Selecting a manufacturer hides
  // any rifle that has no cartridge loaded with a bullet from it.
  function rifleManufacturers(rifle, userBullets) {
    const manufacturers = new Set();
    for (const cartridge of rifle.cartridges) {
      const bullet = userBullets.find((b) => b.id === cartridge.bulletId);
      if (bullet) manufacturers.add(bullet.manufacturer);
    }
    return manufacturers;
  }

  const caliberFilter = el('select', { id: 'arsenal-caliber-filter' }, [
    el('option', { value: ALL_VALUE, i18n: 'fields.bulletFilterAllCalibers' })
  ]);
  const manufacturerFilter = el('select', { id: 'arsenal-manufacturer-filter' }, [
    el('option', { value: ALL_VALUE, i18n: 'fields.bulletFilterAllManufacturers' })
  ]);
  caliberFilter.addEventListener('change', refreshLibraryView);
  manufacturerFilter.addEventListener('change', refreshLibraryView);

  const resetFiltersButton = el('button', { class: 'secondary', id: 'arsenal-reset-filters', i18n: 'arsenal.resetFiltersButton' });
  function resetFilters() {
    caliberFilter.value = ALL_VALUE;
    manufacturerFilter.value = ALL_VALUE;
    refreshLibraryView();
  }
  resetFiltersButton.addEventListener('click', resetFilters);

  const filterCard = el('div', { class: 'card', id: 'arsenal-filter-card' }, [
    el('div', { class: 'arsenal-filter-row' }, [
      el('div', { class: 'field' }, [el('label', { i18n: 'fields.bulletCaliberFilter' }), caliberFilter]),
      el('div', { class: 'field' }, [el('label', { i18n: 'fields.bulletManufacturerFilter' }), manufacturerFilter])
    ]),
    resetFiltersButton
  ]);

  function rebuildFilterSelect(select, values, allLabelKey, previousValue) {
    clear(select);
    select.appendChild(el('option', { value: ALL_VALUE, i18n: allLabelKey }));
    for (const v of values) select.appendChild(el('option', { value: v, text: v }));
    select.value = values.includes(previousValue) ? previousValue : ALL_VALUE;
  }

  // Ordered by actual bore diameter, not a string sort of the designation
  // labels — same reasoning as bullet-section.js's own filter. Every
  // label here (bullet- or rifle-derived) traces back to some user
  // bullet's own caliberM via bulletCaliberLabel(), so one lookup built
  // from *every* bullet (not just whatever the manufacturer filter
  // currently narrows to) covers both.
  function sortCaliberLabelsByDiameter(labels, allBullets) {
    const caliberMByLabel = new Map();
    for (const b of allBullets) {
      const label = bulletCaliberLabel(b);
      if (!caliberMByLabel.has(label)) caliberMByLabel.set(label, b.caliberM);
    }
    return [...labels].sort((a, b) => caliberMByLabel.get(a) - caliberMByLabel.get(b));
  }

  // Manufacturer only ever describes a bullet directly, so its own option
  // list is always driven from (possibly caliber-filtered) bullets alone
  // — same mutual-narrowing bulletSection.js's own picker filters use.
  // A rifle has no manufacturer of its own, but a manufacturer selection
  // still hides any rifle none of whose cartridges carry a bullet from it
  // (see renderRifles()) — so the caliber list has to match: it includes
  // a rifle-derived caliber only from a rifle that would still be shown
  // under the current manufacturer filter, same as it only includes a
  // bullet-derived caliber from a bullet that matches it.
  function refreshFilterOptions() {
    const bullets = loadUserBullets();
    const rifles = loadUserRifles();
    const currentCaliber = caliberFilter.value;
    const currentManufacturer = manufacturerFilter.value;

    const manufacturers = [...new Set(
      bullets.filter((b) => currentCaliber === ALL_VALUE || bulletCaliberLabel(b) === currentCaliber).map((b) => b.manufacturer)
    )].sort();

    const bulletCalibers = bullets
      .filter((b) => currentManufacturer === ALL_VALUE || b.manufacturer === currentManufacturer)
      .map((b) => bulletCaliberLabel(b));
    const rifleCalibers = rifles
      .filter((r) => currentManufacturer === ALL_VALUE || rifleManufacturers(r, bullets).has(currentManufacturer))
      .flatMap((r) => [...rifleDesignations(r, bullets)]);
    const calibers = sortCaliberLabelsByDiameter([...new Set([...bulletCalibers, ...rifleCalibers])], bullets);

    rebuildFilterSelect(manufacturerFilter, manufacturers, 'fields.bulletFilterAllManufacturers', currentManufacturer);
    rebuildFilterSelect(caliberFilter, calibers, 'fields.bulletFilterAllCalibers', currentCaliber);

    // Nothing to filter — the whole card (including "Reset filters") only
    // adds noise to an empty library.
    filterCard.style.display = (bullets.length === 0 && rifles.length === 0) ? 'none' : '';
  }

  // The one place that re-derives filter options and re-renders both
  // lists together — called after anything that changes what's in the
  // library (add/edit/delete/import/export/caliber-designations-loaded),
  // so the filters and the lists they drive can never go stale relative
  // to each other. A few call sites that only touch comparison state
  // (nothing about the library itself changed) call renderRifles() alone
  // instead — see their own comments.
  function refreshLibraryView() {
    refreshFilterOptions();
    renderActiveRifle();
    renderRifles();
    renderBullets();
    renderScopes();
    renderReticles();
  }

  // Purely local bookkeeping (see user-library.js) — never shown for a
  // built-in entry (which has no such field at all), only ever for the
  // user's own bullets/rifles once they've been created/edited/imported
  // since their last export.
  function unsavedBadge(entry) {
    if (!entry.unsaved) return null;
    return el('span', { class: 'unsaved-badge', title: t('arsenal.unsavedBadgeTitle'), text: t('arsenal.unsavedBadge') });
  }

  // A rifle with no cartridges has nothing to offer Trajectory/Hit
  // Probability (no muzzle velocity, no bullet) — shown on every row that
  // has one, active or not, so it's visible before you even open it.
  function unusableBadge(rifle) {
    if (rifle.cartridges.length > 0) return null;
    return el('span', { class: 'unusable-badge', title: t('arsenal.unusableBadgeTitle'), text: t('arsenal.unusableBadge') });
  }

  // Writes one file of the given records and marks them saved.
  function exportFile(filename, { bullets = [], rifles = [], scopes = [], reticles = [] }) {
    downloadJsonFile(filename, serializeExport(buildExportPayload({ bullets, rifles, scopes, reticles })));
    markUserBulletsSaved(bullets.map((b) => b.id));
    markUserRiflesSaved(rifles.map((r) => r.id));
    markUserScopesSaved(scopes.map((r) => r.id));
    markUserReticlesSaved(reticles.map((r) => r.id));
    refreshLibraryView();
  }

  function exportSingleBullet(bullet) {
    exportFile(`gb-bullet-${sanitizeFilename(bullet.name)}.json`, { bullets: [bullet] });
  }

  // Bundles the rifle together with whatever user-library bullets its own
  // cartridges reference — see the mount() function's own class comment
  // for why every cartridge should already resolve to one — and its scope,
  // when that is one of the user's own, with the user's reticles it lists.
  function exportSingleRifle(rifle) {
    const allUserBullets = loadUserBullets();
    const bulletIds = collectRifleBulletIds(rifle, new Set(allUserBullets.map((b) => b.id)));
    const optics = exportBundle({ rifles: [rifle], userScopes: loadUserScopes(), userReticles: loadUserReticles() });
    exportFile(`gb-rifle-${sanitizeFilename(rifle.name)}.json`, {
      bullets: allUserBullets.filter((b) => bulletIds.has(b.id)), rifles: [rifle], ...optics
    });
  }

  // A scope, with the user's reticles it lists.
  function exportSingleScope(scope) {
    const optics = exportBundle({ scopes: [scope], userScopes: loadUserScopes(), userReticles: loadUserReticles() });
    exportFile(`gb-scope-${sanitizeFilename(scope.name)}.json`, optics);
  }

  function exportSingleReticle(reticle) {
    exportFile(`gb-reticle-${sanitizeFilename(reticle.name)}.json`, { reticles: [reticle] });
  }

  // Built-in-library records have no modifiedAt at all; a user record
  // saved before this field existed won't either, until its next save —
  // both cases just omit the line rather than showing a bogus date.
  // Shown as YYYY-MM-DD HH:MM in the viewer's own time zone, hand-formatted
  // (not toLocaleString) so the layout doesn't vary with the UI locale.
  function lastModifiedLabel(entry) {
    if (!entry.modifiedAt) return null;
    const date = isoDateTime(entry.modifiedAt);
    if (!date) return null;
    return t('arsenal.lastModified', { date });
  }

  // === Comparison: up to two rifle+cartridge configs, side by side ===
  //
  // A comparison entry is a (rifleId, cartridgeId) pointer, resolved fresh
  // against the current Arsenal on every render — same spirit as
  // activeRifleId/activeCartridgeId above, which stage the same shaped
  // pointer rather than a snapshot, so an edit to the rifle/cartridge
  // afterward is always reflected. Returns null for a pointer that no
  // longer resolves (deleted since being marked) — shouldn't normally
  // happen, since the rifle/cartridge delete handlers below prune
  // comparison-state.js first, but
  // callers still check for it rather than assume.
  function resolveComparisonConfig(sel) {
    const rifle = loadUserRifles().find((r) => r.id === sel.rifleId);
    if (!rifle) return null;
    const cartridge = rifle.cartridges.find((c) => c.id === sel.cartridgeId);
    if (!cartridge) return null;
    return { rifle, cartridge };
  }

  // A user rifle's cartridge is meant to always point at a user-library
  // bullet (cartridge-form.js copies a built-in bullet in on save rather
  // than referencing it directly — see its own comment), but hand-
  // authored or imported data isn't guaranteed to hold that invariant —
  // falls back to the built-in catalog for anything not found locally,
  // the same two-step lookup bulletSection.js's findKnownBullet() uses for
  // the rifle-driven "lock to bullet" path.
  async function resolveComparisonBullet(cartridge) {
    const userBullet = loadUserBullets().find((b) => b.id === cartridge.bulletId);
    if (userBullet) return userBullet;
    return loadBullet(cartridge.bulletId);
  }

  function bulletProfileValues(bullet) {
    if (bullet.profile.type === 'cdTable') {
      return { cdTable: bullet.profile.table, massKg: bullet.massKg, caliberM: bullet.caliberM };
    }
    return { bc: bullet.profile.bc, dragModel: bullet.profile.model, massKg: bullet.massKg };
  }

  function clickSettingsFor(rifle) {
    return clickSettingsFromRifleRecord(rifle);
  }

  function rifleTwistM(rifle) {
    return rifle.defaultRiflingTwistM ?? null;
  }

  // A rifle chambers one caliber — once any of its cartridges already has
  // a resolvable bullet, that bullet's own caliber governs every other
  // cartridge on the same rifle too, so the cartridge form's own caliber
  // filter locks to it (see cartridge-form.js's own lockedCaliberM).
  // Checking every cartridge (not just "other" ones) means editing the
  // very cartridge that first established the caliber still finds it —
  // consistent, since its own bullet is exactly why it's locked. A rifle
  // with no cartridge carrying a resolvable bullet yet (its first one
  // being added right now, or a rifle whose only cartridges still
  // reference a since-deleted bullet) returns null — nothing to lock to.
  //
  // Exception: editing the rifle's *only* cartridge (editingCartridgeId
  // matches it, and there's nothing else on the rifle to stay consistent
  // with) leaves the choice open too — there's no sibling caliber to
  // protect, so the user is free to change their mind about what this
  // cartridge itself chambers.
  function lockedCaliberMForRifle(rifle, userBullets, editingCartridgeId = null) {
    if (editingCartridgeId != null && rifle.cartridges.length === 1 && rifle.cartridges[0].id === editingCartridgeId) {
      return null;
    }
    for (const cartridge of rifle.cartridges) {
      const bullet = userBullets.find((b) => b.id === cartridge.bulletId);
      if (bullet) return bullet.caliberM;
    }
    return null;
  }

  // Miller's-formula stability inputs for one saved rifle+cartridge
  // combination — used by both renderCartridges()'s per-row chip and
  // renderRifles()'s collapsed-row chip. A saved cartridge's bulletId is
  // meant to always resolve to a user-library bullet (see
  // resolveComparisonBullet()'s own comment above) — this reads that same
  // way, just without the built-in-catalog fallback, since a stability
  // chip has no need to await a network fetch for what should already be
  // local.
  function stabilityValuesFor(rifle, cartridge, userBullets) {
    const bullet = userBullets.find((b) => b.id === cartridge.bulletId);
    return {
      massKg: bullet ? bullet.massKg : null,
      caliberM: bullet ? bullet.caliberM : null,
      lengthM: bullet ? bullet.lengthM : null,
      muzzleVelocity: cartridge.muzzleVelocity,
      riflingTwistM: rifleTwistM(rifle)
    };
  }

  // Builds one config's full engine input: everything the rifle/cartridge/
  // bullet themselves fix, plus whatever's shared across both configs
  // being compared (maxRange + the chart's dense sampling resolution,
  // atmosphere+wind from the Comparison section's own control). No line-of-sight
  // incline input here — the Comparison section doesn't offer one, so
  // every comparison is a flat (losAngleRad: 0) shot, the same engine
  // default used anywhere else that field isn't shown.
  function buildComparisonState(rifle, cartridge, bullet, shared, zeroDonorBallistics) {
    return {
      ...shared,
      sightHeightM: rifle.defaultSightHeightM,
      zeroRange: rifle.defaultZeroRangeM,
      losAngleRad: 0,
      muzzleVelocity: cartridge.muzzleVelocity,
      referenceTempC: cartridge.referenceTempC,
      velocityTempSensitivity: cartridge.velocityTempSensitivity,
      ...bulletProfileValues(bullet),
      // Spin drift's own inputs (silent here too, same as Range Solver —
      // no hint UI in this chart, it just factors in when enabled,
      // computable, and — for zeroForSpinDrift specifically — opted into
      // separately in Settings). caliberM/lengthM re-asserted explicitly since
      // bulletProfileValues() only includes caliberM for the cdTable
      // profile, never lengthM for either profile (see bullet-section.js's
      // own getStabilityValues() for why that gap exists).
      caliberM: bullet.caliberM,
      lengthM: bullet.lengthM,
      riflingTwistM: rifleTwistM(rifle),
      twistDirection: rifle.defaultTwistDirection,
      spinDriftMode: getSpinDriftMode(),
      zeroForSpinDrift: isZeroForSpinDriftEnabled(),
      // "Zeroed with a different cartridge" — see zero-donor.js. Resolved
      // by the caller (recomputeComparisonChart()) alongside this config's
      // own bullet, since it's an async lookup too.
      zeroDonorBallistics
    };
  }

  // The top-of-page "for comparison" list: each selected config with a
  // button to drop it. The Comparison section itself (see
  // renderComparisonSection() below) appears automatically once there are
  // exactly two — no separate button needed to reveal it. Hidden entirely
  // (no card at all) while nothing is selected.
  function renderComparisonSummary() {
    clear(comparisonSummaryEl);
    const selection = getComparisonSelection();
    if (selection.length === 0) return;

    const rows = selection.map((sel) => {
      const config = resolveComparisonConfig(sel);
      const removeButton = el('button', { class: 'secondary', i18n: 'arsenal.removeFromComparisonButton' });
      removeButton.addEventListener('click', () => {
        removeFromComparison(sel.rifleId, sel.cartridgeId);
        renderRifles(); // just the row's own "Add/Remove comparison" label — the library itself didn't change
        renderComparisonSummary();
        renderComparisonSection();
      });
      const info = config
        ? el('div', { class: 'arsenal-row-info' }, [
          el('strong', { text: config.rifle.name }),
          el('span', { class: 'hint', text: ` — ${config.cartridge.name}` })
        ])
        : el('div', { class: 'arsenal-row-info' }, [el('span', { class: 'hint', i18n: 'arsenal.comparisonStaleEntry' })]);
      return el('div', { class: 'arsenal-row' }, [info, el('div', { class: 'arsenal-row-actions' }, [removeButton])]);
    });

    const children = [el('h2', { i18n: 'arsenal.forComparisonLabel' }), ...rows];
    comparisonSummaryEl.appendChild(el('div', { class: 'card' }, children));
  }

  // The "Comparison" section itself — a brief summary of both configs, a
  // shared atmosphere+wind control, a shared max-range input, and a chart
  // formatted like the Trajectory page's own (same column selector, same
  // zoom/pan sliders, same 20-point-per-window resolution cap) but with
  // one series per configuration plus a legend. Renders nothing at all
  // (an empty comparisonSectionEl) unless exactly two configs are
  // currently selected — appearing/disappearing is purely a function of
  // selection size, not its own open/closed state.
  // Redraws the Comparison chart, when there is one: drawn while the lists
  // are hidden behind a form, it comes out with no size.
  let redrawComparisonChart = null;
  function renderComparisonSection() {
    clear(comparisonSectionEl);
    redrawComparisonChart = null;
    const selection = getComparisonSelection();
    if (selection.length !== 2) return;

    const configs = selection.map(resolveComparisonConfig);
    if (configs.some((c) => !c)) return; // a stale pointer — shouldn't happen, see resolveComparisonConfig()

    const distanceUnit = getUnit('distance');
    const distanceChoice = unitChoice('range', distanceUnit);
    const energyChoice = unitChoice('energy', getUnit('energy'));
    const velocityChoice = unitChoice('velocity', getUnit('velocity'));
    const smallLengthChoice = displayChoice('smallLength');

    const summaryRows = configs.map(({ rifle, cartridge }) => el('p', { class: 'hint' }, [
      el('strong', { text: rifle.name }),
      document.createTextNode(` — ${cartridge.name}, ${siToDisplay('muzzleVelocity', cartridge.muzzleVelocity, velocityChoice.unit).toFixed(0)} ${velocityChoice.label}`)
    ]));

    const pool = getPool();
    const atmosphere = atmosphereSection({ combinedWind: true, onInput: () => scheduleComparisonRecompute() });
    const maxRangeField = unitField({
      // Reuses the Trajectory page's own "maxRange" field id — the shared
      // FIELD_UNITS entry gives it correct distance-unit conversion, and
      // the shared "fields.maxRange" translation gives it a real label in
      // every language, instead of a bespoke "comparisonMaxRange" id that
      // had neither (FIELD_UNITS has no entry for it, and no locale file
      // defines "fields.comparisonMaxRange"). No DOM id collision risk —
      // this view and the Trajectory page are never mounted at once.
      id: 'maxRange', ...FIELD_BOUNDS.maxRange, step: 10, value: 1000,
      onInput: () => {
        zoomSlider.setBounds(maxRangeField.getEngineValue());
        scheduleComparisonRecompute();
      }
    });

    const chartContainer = el('div', { class: 'chart-container' });
    // The optional effects' own columns (spin drift, Coriolis, Eötvös) need Trajectory's per-effect runs: not offered here.
    const columnSelect = buildChartColumnSelect(COLUMNS.filter((c) => !c.contribution), {
      id: 'comparisonChartColumn', energyChoice, velocityChoice, smallLengthChoice, defaultColumnId: 'drop'
    });

    let zoomRafScheduled = false;
    function scheduleApplyZoom() {
      if (zoomRafScheduled) return;
      zoomRafScheduled = true;
      requestAnimationFrame(() => {
        zoomRafScheduled = false;
        applyZoom();
      });
    }

    const zoomSlider = zoomRangeSlider({
      minWindowM: MIN_ZOOM_WINDOW_M,
      idPrefix: 'comparisonChartView',
      onInput: scheduleApplyZoom
    });
    // See the matching comment in trajectory-view.js — sync immediately so
    // the slider starts fully zoomed out over the real default range,
    // not a MIN_ZOOM_WINDOW_M sliver.
    zoomSlider.setBounds(maxRangeField.getEngineValue());

    const legend = el('div', { class: 'chart-legend' }, configs.map(({ rifle, cartridge }, i) => el('span', { class: `chart-legend-item chart-legend-${i === 0 ? 'a' : 'b'}` }, [
      el('span', { class: 'chart-legend-swatch' }),
      document.createTextNode(`${rifle.name} — ${cartridge.name}`)
    ])));
    // Appended/removed from `legend` by renderChart() below, depending on
    // whether the selected column is a drop-family one — kept as one
    // stable node (rather than rebuilt each render) so it can be added
    // and removed with plain appendChild/removeChild.
    const zeroLineLegendItem = lineOfSightLegendItem();

    const axisLabel = el('div', { class: 'chart-axis-label', text: `${t('arsenal.distanceAxisLabel')} (${distanceChoice.label})` });

    let chart = null;
    // Each config's own full-range trajectory, computed once (see
    // recomputeComparisonChart() below) and cached — resampled to the
    // current zoom window on every pan/zoom tick by applyZoom(), same
    // dense-cache-plus-resample design as trajectory-view.js's own chart.
    let denseA = [];
    let denseB = [];
    let pointsA = [];
    let pointsB = [];
    let ctxA = {};
    let ctxB = {};

    function applyZoom() {
      const { startM, endM } = zoomSlider.getWindow();
      pointsA = resampleChartPoints(denseA, startM, endM, CHART_POINTS_TARGET);
      pointsB = resampleChartPoints(denseB, startM, endM, CHART_POINTS_TARGET);
      renderChart();
    }

    // The two configs are resampled to the same [startM, endM] window
    // (see applyZoom() above) so they land on the same range grid — but a
    // config that doesn't actually reach the window's far edge (e.g.
    // underpowered at that range) is clamped short by resampleChartPoints()
    // and would otherwise return a shorter points array than the other.
    // Building the shared label set as the *union* of both configs' own
    // ranges (rather than assuming they match) keeps the two series
    // correctly aligned to one X axis regardless.
    function unionRangesM(pointsList) {
      const set = new Set();
      for (const points of pointsList) for (const p of points) set.add(Math.round(mToMm(p.range)));
      return [...set].sort((a, b) => a - b).map((mm) => mmToM(mm));
    }

    function seriesFor(points, labelsM, col, ctx) {
      const byRange = new Map(points.map((p) => [Math.round(mToMm(p.range)), p]));
      // Full precision, not rounded to col.decimals — see the matching
      // comment on trajectory-view.js's own renderChart().
      return labelsM.map((rM) => {
        const p = byRange.get(Math.round(mToMm(rM)));
        if (!p) return null; // this config has no sample at this range — Chartist treats null as a data hole
        try {
          return col.value(p, ctx);
        } catch {
          return null;
        }
      });
    }

    function renderChart() {
      const col = COLUMNS.find((c) => c.id === columnSelect.value);
      const labelsM = unionRangesM([pointsA, pointsB]);
      const labels = labelsM.map((m) => Math.round(siToDisplay('range', m, distanceUnit)));
      const series = [seriesFor(pointsA, labelsM, col, ctxA), seriesFor(pointsB, labelsM, col, ctxB)];
      if (col.showLineOfSight) series.push(lineOfSightSeries(labels.length));

      // removeChild() throws if the node isn't currently a child (unlike
      // e.g. classList.toggle) — guard with parentNode rather than calling
      // it unconditionally, since renderChart()'s very first call may run
      // with the item never having been appended at all.
      if (zeroLineLegendItem.parentNode === legend) legend.removeChild(zeroLineLegendItem);
      if (col.showLineOfSight) legend.appendChild(zeroLineLegendItem);

      const options = {
        fullWidth: true,
        chartPadding: { right: 24 },
        axisY: { onlyInteger: false },
        axisX: { labelInterpolationFnc: thinChartLabels(chartContainer, labels) },
        showPoint: false,
        lineSmooth: true // default cubic (monotoneCubic) smoothing
      };
      if (chart) chart.update({ labels, series }, options);
      else chart = new LineChart(chartContainer, { labels, series }, options);
    }

    columnSelect.addEventListener('change', renderChart);

    redrawComparisonChart = () => { if (chart) renderChart(); };

    let latestRequestId = 0;
    async function recomputeComparisonChart() {
      const id = ++latestRequestId;
      const shared = { maxRange: maxRangeField.getEngineValue(), rangeStep: CHART_DENSE_RANGE_STEP_M, ...atmosphere.getValues() };
      try {
        const [[bulletA, bulletB], [zeroDonorA, zeroDonorB]] = await Promise.all([
          Promise.all(configs.map((c) => resolveComparisonBullet(c.cartridge))),
          Promise.all(configs.map((c) => resolveZeroDonorBallistics(c.rifle, c.cartridge)))
        ]);
        if (id !== latestRequestId) return; // superseded by a newer input
        const stateA = buildComparisonState(configs[0].rifle, configs[0].cartridge, bulletA, shared, zeroDonorA);
        const stateB = buildComparisonState(configs[1].rifle, configs[1].cartridge, bulletB, shared, zeroDonorB);
        const [resultA, resultB] = await Promise.all([pool.run('trajectory', stateA), pool.run('trajectory', stateB)]);
        if (id !== latestRequestId) return;
        denseA = resultA.points;
        denseB = resultB.points;
        ctxA = { clickSettings: clickSettingsFor(configs[0].rifle), massKg: bulletA.massKg };
        ctxB = { clickSettings: clickSettingsFor(configs[1].rifle), massKg: bulletB.massKg };
        applyZoom();
      } catch {
        if (id !== latestRequestId) return;
        // Leave the chart showing its last good state, same posture as
        // trajectory-view.js's own recomputeChart().
      }
    }

    let rafScheduled = false;
    function scheduleComparisonRecompute() {
      if (rafScheduled) return;
      rafScheduled = true;
      requestAnimationFrame(() => {
        rafScheduled = false;
        recomputeComparisonChart();
      });
    }

    comparisonSectionEl.appendChild(el('div', { class: 'card' }, [
      el('h2', { i18n: 'arsenal.comparisonHeading' }),
      ...summaryRows,
      atmosphere.node,
      maxRangeField.node
    ]));
    comparisonSectionEl.appendChild(el('div', { class: 'card' }, [
      el('div', { class: 'card-header-row' }, [
        el('h2', { i18n: 'trajectory.chartHeading' }),
        downloadButton({
          label: t('trajectory.downloadChartSvg'),
          onClick: () => exportChartSvg(chartContainer, 'comparison-chart.svg')
        })
      ]),
      el('div', { class: 'field' }, [el('label', { i18n: 'trajectory.chartColumnLabel' }), columnSelect]),
      legend,
      chartContainer,
      axisLabel,
      zoomSlider.node
    ]));

    recomputeComparisonChart();
  }

  function renderBullets() {
    clear(bulletsListEl);
    bulletRows.clear();
    const allBullets = loadUserBullets();
    // Two independently-created bullets (e.g. merged in from another
    // device) can coincidentally share a name. This is a pure, unstored display
    // label: never touches the record itself, just what's shown here.
    const bulletLabels = disambiguateByName(allBullets);
    const caliber = caliberFilter.value;
    const manufacturer = manufacturerFilter.value;
    const bullets = allBullets.filter((b) =>
      (caliber === ALL_VALUE || bulletCaliberLabel(b) === caliber) &&
      (manufacturer === ALL_VALUE || b.manufacturer === manufacturer)
    );
    if (bullets.length === 0) {
      // Distinguish "nothing saved yet" from "nothing matches the
      // filter" — showing the former while a filter is just hiding
      // everything would wrongly suggest the Arsenal itself is empty.
      const emptyKey = allBullets.length === 0 ? 'arsenal.noBullets' : 'arsenal.noBulletsFiltered';
      bulletsListEl.appendChild(el('p', { class: 'hint', i18n: emptyKey }));
    }
    for (const bullet of bullets) {
      const grains = Math.round(kgToGrain(bullet.massKg));
      const modifiedLabel = lastModifiedLabel(bullet);
      const editButton = el('button', { class: 'secondary', i18n: 'arsenal.editButton' });
      editButton.addEventListener('click', () => openBulletForm(bullet.id));
      const deleteButton = el('button', { class: 'secondary', i18n: 'arsenal.deleteButton' });
      deleteButton.addEventListener('click', () => {
        // A cartridge whose bulletId points at this bullet is meaningless
        // once it's gone (see the cartridge form's own "a cartridge always
        // resolves to a real user-library bullet" invariant) — deleting the
        // bullet takes every such cartridge, on every rifle, with it,
        // rather than leaving orphaned references behind. The confirm
        // prompt names the count so this isn't a silent side effect.
        const rifles = loadUserRifles();
        const affectedCartridgeCount = rifles.reduce(
          (sum, rifle) => sum + rifle.cartridges.filter((c) => c.bulletId === bullet.id).length, 0
        );
        const message = affectedCartridgeCount > 0
          ? t('arsenal.confirmDeleteBulletWithCartridges', { name: bullet.name, count: affectedCartridgeCount })
          : t('arsenal.confirmDeleteBullet', { name: bullet.name });
        if (!confirm(message)) return;

        for (const rifle of rifles) {
          const removedIds = rifle.cartridges.filter((c) => c.bulletId === bullet.id).map((c) => c.id);
          if (removedIds.length === 0) continue;
          saveUserRifle({ ...rifle, cartridges: rifle.cartridges.filter((c) => c.bulletId !== bullet.id) });
          for (const id of removedIds) removeFromComparison(rifle.id, id);
          if (rifle.id === activeRifleId && removedIds.includes(activeCartridgeId)) {
            const remaining = loadUserRifles().find((r) => r.id === rifle.id).cartridges;
            activeCartridgeId = remaining[0] ? remaining[0].id : null;
          }
        }

        deleteUserBullet(bullet.id);
        refreshLibraryView();
        renderComparisonSummary();
        renderComparisonSection();
      });
      const saveToFileButton = el('button', { class: 'secondary', i18n: 'arsenal.saveToFileButton' });
      saveToFileButton.addEventListener('click', () => exportSingleBullet(bullet));
      const row = el('div', { class: 'arsenal-row' }, [
        el('div', { class: 'arsenal-row-info' }, [
          el('strong', { text: bulletLabels.get(bullet.id) || bullet.name }),
          unsavedBadge(bullet),
          el('span', { class: 'hint', text: ` — ${bullet.manufacturer}, ${bulletCaliberLabel(bullet)}, ${grains}gr` }),
          modifiedLabel ? el('div', { class: 'hint' }, [modifiedLabel]) : null
        ]),
        el('div', { class: 'arsenal-row-actions' }, [saveToFileButton, editButton, deleteButton])
      ]);
      bulletRows.set(bullet.id, row);
      bulletsListEl.appendChild(row);
    }

    bulletsListEl.appendChild(bulletAddButton);
  }

  // Add (id null) or edit one of the user's bullets. `prefill`: values from
  // a tool's "Add to arsenal", shown instead of the stored ones — the point
  // being to bring the entry up to date with what the tool holds.
  function openBulletForm(id, { prefill } = {}) {
    const editing = id ? loadUserBullets().find((b) => b.id === id) : null;
    const form = bulletForm({
      initialValues: prefill || editing || {},
      excludeId: id || undefined,
      onSave: (data) => {
        const collision = findUserBulletByName(data.name, { excludeId: id || undefined });
        if (collision && id) deleteUserBullet(id);
        const savedId = collision ? collision.id : (id || generateUserId('user-bullet'));
        saveUserBullet({ ...collision, ...data, id: savedId });
        refreshLibraryView();
        if (!bulletRows.has(savedId)) resetFilters();
        closeForm(bulletRows.get(savedId));
      }
    });
    openForm(form, {
      heading: editing ? t('arsenal.editingBullet', { name: editing.name }) : t('arsenal.addingBullet'),
      prefilled: Boolean(prefill),
      cancelTarget: () => (id ? bulletRows.get(id) : bulletAddButton)
    });
  }

  // Shared by both the active rifle's own row (renderActiveRifle()) and
  // every "Other rifles" row (renderRifles()) — the cartridge picker,
  // its stability readout, and the Compare toggle, all keyed off
  // whichever cartridge the picker currently names. Only ever built for
  // a rifle that actually has cartridges (a rifle with none has nothing
  // for any of these three to act on). `onCartridgeChange`, when given,
  // additionally fires on every picker change — the active rifle's own
  // row uses it to keep activeCartridgeId (and so the Cartridges list's
  // own "Active" highlight below) in sync with whatever's picked here;
  // an "Other rifles" row has no such hook, since its picker only ever
  // feeds Compare there, the same as before this rework.
  function buildCartridgeControls(rifle, userBullets, { onCartridgeChange, initialCartridgeId } = {}) {
    const select = el('select', { class: 'arsenal-active-cartridge' });
    for (const c of rifle.cartridges) select.appendChild(el('option', { value: c.id, text: c.name }));
    if (initialCartridgeId && rifle.cartridges.some((c) => c.id === initialCartridgeId)) select.value = initialCartridgeId;

    const compareButton = el('button', { class: 'secondary arsenal-compare-toggle' });
    function refreshCompareButton() {
      const cartridgeId = select.value;
      const inComparison = isSelectedForComparison(rifle.id, cartridgeId);
      compareButton.textContent = t(inComparison ? 'arsenal.removeFromComparisonButton' : 'arsenal.addToComparisonButton');
      compareButton.disabled = !inComparison && !canAddToComparison();
      compareButton.title = compareButton.disabled ? t('arsenal.comparisonFullHint') : '';
    }
    const stability = stabilityIndicator();
    function refreshStability() {
      const cartridge = rifle.cartridges.find((c) => c.id === select.value);
      stability.update(cartridge ? stabilityValuesFor(rifle, cartridge, userBullets) : {});
    }
    select.addEventListener('change', () => {
      refreshStability();
      refreshCompareButton();
      if (onCartridgeChange) onCartridgeChange(select.value);
    });
    select.addEventListener('click', (e) => e.stopPropagation?.());
    compareButton.addEventListener('click', (e) => {
      e.stopPropagation?.();
      const cartridgeId = select.value;
      if (isSelectedForComparison(rifle.id, cartridgeId)) {
        removeFromComparison(rifle.id, cartridgeId);
      } else {
        addToComparison(rifle.id, cartridgeId);
      }
      // Both lists — the toggled row could be the active rifle's own, or
      // one from "Other rifles" — plus the library itself didn't change,
      // just the comparison selection.
      renderActiveRifle();
      renderRifles();
      renderComparisonSummary();
      renderComparisonSection();
    });

    refreshStability();
    refreshCompareButton();

    return { select, compareButton, stability };
  }

  // The active rifle's own Cartridges section — its list (each row
  // clickable to make it the active cartridge, per the ask, with the
  // currently-active one marked), a prominent warning in place of the
  // list when there are none (this rifle is unusable — see
  // commitActiveRifleOnDone()), and Add Cartridge. Only ever called for
  // the active rifle now — cartridge management no longer shows for any
  // other row.
  function renderCartridgesSection(rifle) {
    const cartridgesListEl = el('div');
    cartridgeRows.clear();
    const userBullets = loadUserBullets();
    const velocityChoice = unitChoice('velocity', getUnit('velocity'));
    for (const cartridge of rifle.cartridges) {
      const editButton = el('button', { class: 'secondary', i18n: 'arsenal.editButton' });
      editButton.addEventListener('click', (e) => {
        e.stopPropagation?.();
        openCartridgeForm(rifle.id, cartridge.id);
      });
      const deleteButton = el('button', { class: 'secondary', i18n: 'arsenal.deleteButton' });
      deleteButton.addEventListener('click', (e) => {
        e.stopPropagation?.();
        if (!confirm(t('arsenal.confirmDeleteCartridge', { name: cartridge.name }))) return;
        // Clear a stale "zeroed with" reference on any sibling that
        // borrowed this cartridge's own zero (see zero-donor.js) — it no
        // longer exists to borrow from.
        const remaining = rifle.cartridges
          .filter((c) => c.id !== cartridge.id)
          .map((c) => (c.zeroedWithCartridgeId === cartridge.id ? { ...c, zeroedWithCartridgeId: null } : c));
        saveUserRifle({ ...rifle, cartridges: remaining });
        if (activeCartridgeId === cartridge.id) activeCartridgeId = remaining[0] ? remaining[0].id : null;
        removeFromComparison(rifle.id, cartridge.id);
        // Removing a cartridge can change which caliber(s)/manufacturer(s)
        // this rifle has (see rifleDesignations()/rifleManufacturers()) —
        // refresh the filters and both rifle lists.
        refreshLibraryView();
        renderComparisonSummary();
        renderComparisonSection();
      });
      const isActiveCartridge = cartridge.id === activeCartridgeId;
      // Clone is offered on the active cartridge only.
      let cloneButton = null;
      if (isActiveCartridge) {
        cloneButton = el('button', { class: 'secondary', id: 'arsenal-clone-cartridge', i18n: 'arsenal.cloneButton' });
        cloneButton.addEventListener('click', (e) => {
          e.stopPropagation?.();
          cloneCartridge(rifle, cartridge);
        });
      }
      const cartridgeStability = stabilityIndicator();
      cartridgeStability.update(stabilityValuesFor(rifle, cartridge, userBullets));
      // "Zeroed with a different cartridge" (zero-donor.js) — the two
      // badges are mutually exclusive by construction (no chaining: a
      // donor for others can never itself have a donor), but checked
      // independently rather than assumed.
      const zeroDonor = cartridge.zeroedWithCartridgeId
        ? rifle.cartridges.find((c) => c.id === cartridge.zeroedWithCartridgeId)
        : null;
      const isZeroDonorForOthers = rifle.cartridges.some((c) => c.zeroedWithCartridgeId === cartridge.id);
      const row = el('div', { class: 'arsenal-row row-clickable' }, [
        el('div', { class: 'arsenal-row-info' }, [
          el('strong', { text: cartridge.name }),
          isActiveCartridge ? el('span', { class: 'active-badge', text: t('arsenal.activeCartridgeBadge') }) : null,
          zeroDonor
            ? el('span', { class: 'zero-recipient-badge', title: t('arsenal.zeroRecipientBadgeTitle', { name: zeroDonor.name }), text: t('arsenal.zeroRecipientBadge') })
            : null,
          isZeroDonorForOthers
            ? el('span', { class: 'zero-donor-badge', title: t('arsenal.zeroDonorBadgeTitle'), text: t('arsenal.zeroDonorBadge') })
            : null,
          el('span', { class: 'hint', text: ` — ${siToDisplay('muzzleVelocity', cartridge.muzzleVelocity, velocityChoice.unit).toFixed(0)} ${velocityChoice.label}` }),
          cartridgeStability.node
        ]),
        el('div', { class: 'arsenal-row-actions' }, [cloneButton, editButton, deleteButton])
      ]);
      row.addEventListener('click', () => {
        activeCartridgeId = cartridge.id;
        renderActiveRifle();
      });
      cartridgeRows.set(cartridge.id, row);
      cartridgesListEl.appendChild(row);
    }
    if (rifle.cartridges.length === 0) {
      cartridgesListEl.appendChild(el('p', { class: 'hint warning', i18n: 'arsenal.noCartridgesWarning' }));
    }

    cartridgeAddButton = el('button', { class: 'secondary', id: 'arsenal-add-cartridge', i18n: 'arsenal.addCartridgeButton' });
    cartridgeAddButton.addEventListener('click', () => openCartridgeForm(rifle.id, null));
    cartridgesListEl.appendChild(cartridgeAddButton);

    return el('div', { class: 'input-section nested' }, [
      el('h4', { i18n: 'arsenal.cartridgesHeading' }),
      cartridgesListEl
    ]);
  }

  // Add (id null) or edit a cartridge of the active rifle. `precision`: a
  // value for its precision field that isn't stored yet (the Rifle
  // Precision tool's "Set as cartridge precision…").
  function openCartridgeForm(rifleId, id, { precision } = {}) {
    const rifle = loadUserRifles().find((r) => r.id === rifleId);
    const editing = id ? rifle.cartridges.find((c) => c.id === id) : null;
    const siblings = rifle.cartridges.filter((c) => c.id !== id);
    const form = cartridgeForm({
      initialValues: { ...editing, ...(precision ? { precision } : {}) },
      riflingTwistM: rifleTwistM(rifle),
      lockedCaliberM: lockedCaliberMForRifle(rifle, loadUserBullets(), id),
      siblingNames: siblings.map((c) => c.name),
      // "Zeroed with a different cartridge" (zero-donor.js) — every other
      // cartridge on this rifle, to populate the "Zeroed with" picker
      // (which excludes any sibling that's itself already a recipient —
      // no chaining), and whether this cartridge is currently a donor for
      // one of them (a brand-new cartridge can never be — nothing yet
      // points at it).
      siblingCartridges: siblings,
      isZeroDonorForOthers: Boolean(id) && rifle.cartridges.some((c) => c.zeroedWithCartridgeId === id),
      onSave: (data) => {
        // The rifle as stored now, not as it was when the form opened: a
        // sync may have changed it since.
        const current = loadUserRifles().find((r) => r.id === rifleId) || rifle;
        const savedId = id || generateUserId('user-cartridge');
        const saved = { ...data, id: savedId };
        const cartridges = current.cartridges.some((c) => c.id === savedId)
          ? current.cartridges.map((c) => (c.id === savedId ? saved : c))
          : [...current.cartridges, saved];
        saveUserRifle({ ...current, cartridges });
        // A brand-new cartridge is a reasonable default active one for
        // a rifle that previously had none (or none active yet).
        if (!activeCartridgeId) activeCartridgeId = savedId;
        // A new/edited cartridge can add a caliber/manufacturer to this
        // rifle (and, via the cartridge form's own built-in-bullet-copy
        // behavior, add a bullet to the library too) — refresh both
        // lists and the filters.
        refreshLibraryView();
        closeForm(cartridgeRows.get(savedId));
      }
    });
    openForm(form, {
      heading: editing
        ? t('arsenal.editingCartridge', { name: editing.name, rifle: rifle.name })
        : t('arsenal.addingCartridge', { rifle: rifle.name }),
      prefilled: Boolean(precision),
      cancelTarget: () => (id ? cartridgeRows.get(id) : cartridgeAddButton)
    });
  }

  // "Clone cartridge": a copy of the active cartridge, added to the same
  // rifle under the name picked in the Clone modal, and made the active
  // cartridge — the copy is what the user goes on to change. Copied from
  // the record as stored when Clone is pressed.
  function cloneCartridge(rifle, cartridge) {
    const takenNames = rifle.cartridges.map((c) => c.name);
    showCloneDialog({
      headingKey: 'arsenal.cloneCartridgeHeading',
      intro: t('arsenal.cloneCartridgeIntro', { name: cartridge.name }),
      proposedName: proposeCloneName(cartridge.name, takenNames, cloneNameFormat),
      takenNames,
      onClone: (name) => {
        const current = loadUserRifles().find((r) => r.id === rifle.id);
        const source = current && current.cartridges.find((c) => c.id === cartridge.id);
        if (!source) return;
        const id = generateUserId('user-cartridge');
        saveUserRifle({ ...current, cartridges: [...current.cartridges, cloneCartridgeRecord(source, { id, name })] });
        activeCartridgeId = id;
        refreshLibraryView();
      }
    });
  }

  // "Clone rifle": a full copy of the active rifle, every cartridge
  // included (see arsenal-clone.js), saved under the name picked in the
  // Clone modal and made the active rifle, its active cartridge the copy
  // of the one active on the original.
  function cloneRifle(rifle) {
    const takenNames = loadUserRifles().map((r) => r.name);
    showCloneDialog({
      headingKey: 'arsenal.cloneRifleHeading',
      intro: t('arsenal.cloneRifleIntro', { name: rifle.name }),
      proposedName: proposeCloneName(rifle.name, takenNames, cloneNameFormat),
      takenNames,
      onClone: (name) => {
        const current = loadUserRifles().find((r) => r.id === rifle.id);
        if (!current) return;
        const saved = saveUserRifle(cloneRifleRecord(current, {
          id: generateUserId('user-rifle'), name, newCartridgeId: () => generateUserId('user-cartridge')
        }));
        const activeIndex = current.cartridges.findIndex((c) => c.id === activeCartridgeId);
        activateRifle(saved, activeIndex === -1 ? undefined : saved.cartridges[activeIndex].id);
      }
    });
  }

  // Makes `rifle` the one shown in the "Active rifle" pane — a purely
  // page-local action (no cookie write, no navigation), same spirit as
  // locations-view.js's own activateLocation(). `preferredCartridgeId`
  // lets a click carry over whichever cartridge a row's own picker was
  // already showing (see renderRifles() below); `rifle: null` is the
  // "no active rifle" reset used by Delete. Allowed even for a rifle
  // with zero cartridges — see commitActiveRifleOnDone()'s own comment
  // for why activation itself is never blocked.
  function stageRifle(rifle, preferredCartridgeId) {
    activeRifleId = rifle ? rifle.id : null;
    activeCartridgeId = rifle
      ? (preferredCartridgeId || (rifle.cartridges[0] ? rifle.cartridges[0].id : null))
      : null;
    refreshLibraryView();
  }

  // The same, as the user's own click on it: brings the pane into view.
  function activateRifle(rifle, preferredCartridgeId) {
    stageRifle(rifle, preferredCartridgeId);
    scrollActiveRifleIntoView();
  }

  function scrollActiveRifleIntoView() {
    activeRifleCard.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // The "Active rifle" pane — full detail for whichever rifle is
  // currently staged (see activateRifle()/commitActiveRifleOnDone()), or
  // a plain explanatory message when the running configuration isn't one
  // of the user's own Arsenal rifles at all (manual entry, or a built-in
  // library pick — neither is "in the Arsenal", so both read the same
  // way here). Always shown regardless of the caliber/manufacturer
  // filters below, same as Locations' own Current-location pane.
  function renderActiveRifle() {
    clear(activeRifleListEl);
    const allRifles = loadUserRifles();
    const rifle = activeRifleId ? allRifles.find((r) => r.id === activeRifleId) : null;

    if (!rifle) {
      activeRifleListEl.appendChild(el('div', { class: 'arsenal-row' }, [
        el('div', { class: 'arsenal-row-info' }, [el('span', { i18n: 'arsenal.manualRifleActiveMessage' })])
      ]));
      return;
    }

    const userBullets = loadUserBullets();
    // See renderBullets()'s own comment — Phase 4b display-only
    // disambiguation, computed over every rifle so this pane's label
    // matches whatever renderRifles() would show for the same rifle.
    const rifleLabels = disambiguateByName(allRifles);
    const modifiedLabel = lastModifiedLabel(rifle);

    const editButton = el('button', { class: 'secondary', i18n: 'arsenal.editButton' });
    editButton.addEventListener('click', () => openRifleForm(rifle.id));
    const deleteButton = el('button', { class: 'secondary', i18n: 'arsenal.deleteButton' });
    deleteButton.addEventListener('click', () => {
      if (!confirm(t('arsenal.confirmDeleteRifle', { name: rifle.name }))) return;
      deleteUserRifle(rifle.id);
      removeRifleFromComparison(rifle.id);
      activateRifle(null);
      renderComparisonSummary();
      renderComparisonSection();
    });
    const saveToFileButton = el('button', { class: 'secondary', i18n: 'arsenal.saveToFileButton' });
    saveToFileButton.addEventListener('click', () => exportSingleRifle(rifle));
    // Clone is offered on the active rifle only.
    const cloneButton = el('button', { class: 'secondary', id: 'arsenal-clone-rifle', i18n: 'arsenal.cloneButton' });
    cloneButton.addEventListener('click', () => cloneRifle(rifle));

    const actionChildren = [];
    if (rifle.cartridges.length > 0) {
      const controls = buildCartridgeControls(rifle, userBullets, {
        initialCartridgeId: activeCartridgeId,
        onCartridgeChange: (cartridgeId) => {
          activeCartridgeId = cartridgeId;
          renderActiveRifle();
        }
      });
      actionChildren.push(controls.select, controls.compareButton);
    }
    actionChildren.push(saveToFileButton, cloneButton, editButton, deleteButton);

    activeRifleListEl.appendChild(el('div', { class: 'arsenal-row' }, [
      el('div', { class: 'arsenal-row-info' }, [
        el('strong', { text: rifleLabels.get(rifle.id) || rifle.name }),
        unsavedBadge(rifle),
        unusableBadge(rifle),
        el('span', { class: 'hint', text: t('arsenal.cartridgeCount', { count: rifle.cartridges.length }) }),
        rifleScopeLine(rifle),
        modifiedLabel ? el('div', { class: 'hint' }, [modifiedLabel]) : null
      ]),
      el('div', { class: 'arsenal-row-actions' }, actionChildren)
    ]));

    activeRifleListEl.appendChild(renderCartridgesSection(rifle));
  }

  // "Other rifles" — every rifle except the currently active one (which
  // gets its own full-detail pane above — see renderActiveRifle()), same
  // Current/Known split locations-view.js already uses. Each row still
  // carries its own cartridge picker + Compare toggle (needed
  // independently of which rifle is active — a comparison can pit any
  // two rifle+cartridge configs against each other) but no longer Edit;
  // clicking the row itself (rather than one of its own controls) makes
  // it the active rifle instead.
  function renderRifles() {
    clear(riflesListEl);
    const allRifles = loadUserRifles();
    const userBullets = loadUserBullets();
    // See renderBullets()'s own comment on why — same Phase 4b display-only
    // disambiguation, computed over every rifle including the active one
    // (excluded from this list further below) so its label stays
    // consistent with renderActiveRifle()'s own copy of the same map.
    const rifleLabels = disambiguateByName(allRifles);
    const caliber = caliberFilter.value;
    const manufacturer = manufacturerFilter.value;
    const rifles = allRifles.filter((r) =>
      r.id !== activeRifleId &&
      (caliber === ALL_VALUE || rifleDesignations(r, userBullets).has(caliber)) &&
      (manufacturer === ALL_VALUE || rifleManufacturers(r, userBullets).has(manufacturer))
    );
    if (rifles.length === 0) {
      const emptyKey = allRifles.length <= (activeRifleId ? 1 : 0) ? 'arsenal.noRifles' : 'arsenal.noRiflesFiltered';
      riflesListEl.appendChild(el('p', { class: 'hint', i18n: emptyKey }));
    }
    for (const rifle of rifles) {
      const modifiedLabel = lastModifiedLabel(rifle);

      const deleteButton = el('button', { class: 'secondary', i18n: 'arsenal.deleteButton' });
      deleteButton.addEventListener('click', (e) => {
        e.stopPropagation?.();
        if (!confirm(t('arsenal.confirmDeleteRifle', { name: rifle.name }))) return;
        deleteUserRifle(rifle.id);
        removeRifleFromComparison(rifle.id);
        refreshLibraryView();
        renderComparisonSummary();
        renderComparisonSection();
      });
      const saveToFileButton = el('button', { class: 'secondary', i18n: 'arsenal.saveToFileButton' });
      saveToFileButton.addEventListener('click', (e) => { e.stopPropagation?.(); exportSingleRifle(rifle); });

      const actionChildren = [];
      // A rifle with no cartridges has nothing for the picker/Compare to
      // act on — same guard this control has always had.
      let cartridgeSelect = null;
      if (rifle.cartridges.length > 0) {
        const controls = buildCartridgeControls(rifle, userBullets);
        cartridgeSelect = controls.select;
        actionChildren.push(controls.select, controls.compareButton);
      }
      actionChildren.push(saveToFileButton, deleteButton);

      const row = el('div', { class: 'arsenal-row row-clickable' }, [
        el('div', { class: 'arsenal-row-info' }, [
          el('strong', { text: rifleLabels.get(rifle.id) || rifle.name }),
          unsavedBadge(rifle),
          unusableBadge(rifle),
          el('span', { class: 'hint', text: t('arsenal.cartridgeCount', { count: rifle.cartridges.length }) }),
          rifleScopeLine(rifle),
          modifiedLabel ? el('div', { class: 'hint' }, [modifiedLabel]) : null
        ]),
        el('div', { class: 'arsenal-row-actions' }, actionChildren)
      ]);
      // A rifle with zero cartridges is still activatable — see
      // activateRifle()'s own comment — so it can be reached to add one.
      row.addEventListener('click', () => activateRifle(rifle, cartridgeSelect ? cartridgeSelect.value : null));
      riflesListEl.appendChild(row);
    }

    riflesListEl.appendChild(rifleAddButton);
  }

  function renderExportDialog() {
    clear(exportDialogArea);
    if (!exportDialogState) return;
    const dialog = exportDialog({
      bullets: loadUserBullets(),
      rifles: loadUserRifles(),
      scopes: loadUserScopes(),
      reticles: loadUserReticles().filter((r) => !r.damaged),
      groups: exportDialogState,
      onExport: ({ bulletIds, rifleIds, scopeIds, reticleIds }) => {
        const pick = (list, ids) => list.filter((item) => ids.includes(item.id));
        const filename = exportDialogState.includes('rifles') ? 'gb-arsenal-library.json' : 'gb-arsenal-scopes.json';
        exportDialogState = false;
        exportFile(filename, {
          bullets: pick(loadUserBullets(), bulletIds), rifles: pick(loadUserRifles(), rifleIds),
          scopes: pick(loadUserScopes(), scopeIds), reticles: pick(loadUserReticles(), reticleIds)
        });
        renderExportDialog();
      },
      onCancel: () => {
        exportDialogState = false;
        renderExportDialog();
      }
    });
    exportDialogArea.appendChild(el('div', { class: 'card' }, [
      el('h2', { i18n: 'arsenal.exportDialogHeading' }),
      dialog.node
    ]));
  }

  function renderImportArea() {
    clear(importArea);
    importErrorArea.style.display = 'none';
    importSummaryArea.style.display = 'none';

    if (importErrorKey) {
      importErrorArea.textContent = t(importErrorKey, { limit: formatBytes(MAX_FILE_BYTES) });
      importErrorArea.style.display = '';
      importErrorKey = null;
    }
    if (importSummary || importSummaryText) {
      importSummaryArea.textContent = importSummaryText || t('arsenal.importSummary', importSummary);
      importSummaryArea.style.display = '';
      importSummary = null;
      importSummaryText = null;
    }
    if (!importState) return;

    const dialog = importDialog({
      bullets: importState.bullets,
      rifles: importState.rifles,
      scopes: importState.scopes,
      reticles: importState.reticles,
      invalidReticleNames: importState.invalidReticleNames,
      existingBullets: loadUserBullets(),
      existingRifles: loadUserRifles(),
      existingScopes: loadUserScopes(),
      existingReticles: loadUserReticles(),
      onImport: ({ bulletIds, rifleIds, scopeIds, reticleIds, mode }) => {
        const pick = (list, ids) => list.filter((item) => ids.includes(item.id));
        const plan = planImportBatch({
          bullets: pick(importState.bullets, bulletIds), rifles: pick(importState.rifles, rifleIds),
          scopes: pick(importState.scopes, scopeIds), reticles: pick(importState.reticles, reticleIds), mode,
          existingBullets: loadUserBullets(), existingRifles: loadUserRifles(),
          existingScopes: loadUserScopes(), existingReticles: loadUserReticles(),
          generateBulletId: () => generateUserId('user-bullet'),
          generateRifleId: () => generateUserId('user-rifle'),
          generateScopeId: () => generateUserId('user-scope'),
          generateReticleId: () => generateUserId('user-reticle')
        });

        let saved = 0, skipped = 0;
        const write = (results, importRecord) => {
          for (const { resolved } of results) {
            if (resolved.action === 'save') { importRecord(resolved.record); saved++; } else skipped++;
          }
        };
        // A reticle from a file is stored in today's form (a file from an
        // earlier build may hold its drawing in a longer one); it passed
        // its check above, and keeps its revision and dates.
        write(plan.reticleResults, (record) => importUserReticle(encodeReticleRecord(decodeReticleRecord(record))));
        write(plan.scopeResults, importUserScope);
        write(plan.bulletResults, importUserBullet);
        write(plan.rifleResults, importUserRifle);

        importState = null;
        importSummary = { saved, skipped };
        renderImportArea();
        refreshLibraryView();
      },
      onCancel: () => {
        importState = null;
        renderImportArea();
      }
    });
    importArea.appendChild(el('div', { class: 'card' }, [
      el('h2', { i18n: 'arsenal.importDialogHeading' }),
      dialog.node
    ]));
  }

  // Takes Arsenal export files, and reticle files of 4.3.x — those go
  // through the legacy reticle form instead (see openLegacyReticle()). An
  // export's reticles are checked off the main thread before anything is
  // offered (a reticle is untrusted input, like an SVG import); one that
  // fails is named and left out.
  const fileInput = el('input', { type: 'file', accept: '.json,application/json' });
  fileInput.style.display = 'none';
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files && fileInput.files[0];
    fileInput.value = ''; // clear so picking the same filename again still fires 'change'
    if (!file) return;
    importState = null;
    importSummary = null;
    try {
      if (file.size > MAX_FILE_BYTES) throw Object.assign(new Error('too large'), { code: 'too-large' });
      const text = await file.text();
      if (isLegacyReticleFile(text)) {
        importErrorKey = null;
        renderImportArea();
        await openLegacyReticle(text, file.name || '');
        return;
      }
      const parsed = parseImportPayload(text);
      let invalidReticleNames = [];
      if (parsed.reticles.length) {
        const outcome = await checkReticleRecords(parsed.reticles);
        const valid = outcome.ok ? outcome.valid : parsed.reticles.map(() => false);
        invalidReticleNames = parsed.reticles.filter((_, i) => !valid[i]).map((r) => (typeof r.name === 'string' && r.name) || '?');
        parsed.reticles = parsed.reticles.filter((_, i) => valid[i]);
      }
      importState = { ...parsed, invalidReticleNames };
      importErrorKey = null;
    } catch (err) {
      importState = null;
      importErrorKey = err.code === 'invalid-json' ? 'arsenal.importFileErrorInvalidJson'
        : err.code === 'unsupported-version' ? 'arsenal.importFileErrorNewerVersion'
          : err.code === 'too-large' ? 'arsenal.importFileErrorTooLarge'
            : 'arsenal.importFileErrorInvalidFormat';
    }
    renderImportArea();
  });

  // A reticle file of 4.3.x: read in the import worker, then completed in
  // a modal (legacy-reticle-form.js) and added as an Arsenal reticle —
  // followed, when asked, by the scope form, filled in with the file's
  // optics, the new reticle and its magnification, to finish and save.
  async function openLegacyReticle(text, fileName) {
    const outcome = await loadReticleFile(text);
    if (!outcome.ok) {
      importErrorKey = `reticleDesigner.file.errors.${{ 'invalid-json': 'invalidJson', 'unsupported-version': 'newerVersion', 'too-large': 'tooLarge', timeout: 'timeout' }[outcome.code] || 'invalidFormat'}`;
      renderImportArea();
      return;
    }
    const doc = outcome.doc;
    const form = legacyReticleForm({ doc, fileName });
    showDialog({
      bodyNode: form.node,
      wide: true,
      buttons: [
        {
          label: t('arsenal.legacyAddButton'),
          validate: () => form.validate(),
          onClick: () => {
            const values = form.read();
            const reticle = saveUserReticle({
              ...reticleRecordFromLegacy(doc, values), id: generateUserId('user-reticle')
            });
            importSummaryText = t('arsenal.legacyAdded', { name: reticle.name });
            selectTab('scopes');
            renderImportArea();
            refreshLibraryView();
            if (values.createScope) {
              const ref = values.referenceScope;
              openScopeForm(null, {
                prefill: scopeRecordFromLegacy(doc.legacyScope, {
                  manufacturer: values.manufacturer, model: '', reticleIds: [reticle.id],
                  magnificationMin: ref.zoomMin, magnificationMax: ref.zoomMax
                })
              });
            }
          }
        },
        { label: t('arsenal.cancelButton') }
      ]
    });
  }

  const saveLibraryButton = el('button', { class: 'secondary', id: 'arsenal-save-library', i18n: 'arsenal.saveLibraryButton' });
  saveLibraryButton.addEventListener('click', () => {
    importState = null;
    renderImportArea();
    exportDialogState = ['bullets', 'rifles', 'scopes', 'reticles'];
    renderExportDialog();
  });
  // The Scopes tab's own Save/Load: the same panel and file picker as
  // Save/Load Library, the panel offering just scopes and reticles.
  const saveOpticsButton = el('button', { class: 'secondary', id: 'arsenal-save-optics', i18n: 'arsenal.saveOpticsButton' });
  saveOpticsButton.addEventListener('click', () => {
    importState = null;
    renderImportArea();
    exportDialogState = ['scopes', 'reticles'];
    renderExportDialog();
    if (exportDialogArea.firstChild) exportDialogArea.firstChild.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });
  const loadOpticsButton = el('button', { class: 'secondary', id: 'arsenal-load-optics', i18n: 'arsenal.loadOpticsButton' });
  loadOpticsButton.addEventListener('click', () => {
    exportDialogState = false;
    renderExportDialog();
    fileInput.click();
  });
  const loadLibraryButton = el('button', { class: 'secondary', id: 'arsenal-load-library', i18n: 'arsenal.loadLibraryButton' });
  loadLibraryButton.addEventListener('click', () => {
    exportDialogState = false;
    renderExportDialog();
    fileInput.click();
  });

  // Add (id null) or edit one of the user's rifles; `prefill` as for a
  // bullet's form above.
  function openRifleForm(id, { prefill } = {}) {
    const editing = id ? loadUserRifles().find((r) => r.id === id) : null;
    const form = rifleForm({
      initialValues: prefill || editing || {},
      excludeId: id || undefined,
      scopeChoices: () => ({ arsenal: loadUserScopes(), builtIn: builtInScopes }),
      reticleName,
      onSave: (data) => {
        const collision = findUserRifleByName(data.name, { excludeId: id || undefined });
        const existingRecord = id ? loadUserRifles().find((r) => r.id === id) : null;
        let saved;
        if (collision) {
          if (id) deleteUserRifle(id);
          saved = saveUserRifle({ ...collision, ...data, id: collision.id });
        } else {
          saved = saveUserRifle({ cartridges: [], ...existingRecord, ...data, id: id || generateUserId('user-rifle') });
        }
        // The saved rifle is the active one from here on: a brand-new one
        // has no cartridges yet, and the very next thing to do is add one,
        // which only the active rifle's own pane offers. An edited one was
        // active already, unless it was saved over another.
        if (saved.id === activeRifleId) refreshLibraryView();
        else stageRifle(saved);
        closeForm(activeRifleCard);
      }
    });
    openForm(form, {
      heading: editing ? t('arsenal.editingRifle', { name: editing.name }) : t('arsenal.addingRifle'),
      prefilled: Boolean(prefill),
      cancelTarget: () => (id ? activeRifleCard : rifleAddButton)
    });
  }

  // === Scopes tab: the user's scopes, and the reticles they come with ===
  //
  // Reticles are drawn and edited in the Reticle Designer: Add/Edit here
  // open one there, and its Save to arsenal / Discard changes come back to
  // this tab. A scope's reticles can be the user's own or built-in ones;
  // the built-in reticles load once, in the background, for its form.
  const scopesListEl = el('div');
  const reticlesListEl = el('div');
  let builtInReticles = [];
  let builtInScopes = [];

  function scopeById(id) {
    return loadUserScopes().find((scope) => scope.id === id) || builtInScopes.find((scope) => scope.id === id) || null;
  }
  function reticleName(id) {
    const reticle = getUserReticle(id) || builtInReticles.find((r) => r.id === id);
    return reticle ? reticle.name : null;
  }

  // "Scope: …" on a rifle's row, with the reticle when its scope offers a
  // choice of them; nothing for a rifle without one.
  function rifleScopeLine(rifle) {
    if (!rifle.scopeId) return null;
    const scope = scopeById(rifle.scopeId);
    let name = scope ? scope.name : t('arsenal.scopeMissing');
    if (scope && scope.reticleIds.length > 1 && rifle.reticleId) name += ` — ${reticleName(rifle.reticleId) || t('arsenal.reticleMissing')}`;
    return el('div', { class: 'hint', text: t('arsenal.rifleScopeLine', { name }) });
  }

  // Keeps the rifles linked to scope `fromId` consistent with `scope` —
  // now that scope under its own id (the same one, or the one it was
  // saved over), or null once gone. A rifle keeps its reticle while the
  // scope still lists it; otherwise it takes the scope's only one, or none
  // until picked. Its click values are its own and stay as they are.
  function relinkRifles(fromId, scope) {
    for (const rifle of loadUserRifles()) {
      if (rifle.scopeId !== fromId) continue;
      const next = !scope ? { scopeId: null, reticleId: null } : {
        scopeId: scope.id,
        reticleId: scope.reticleIds.includes(rifle.reticleId) ? rifle.reticleId : (scope.reticleIds.length === 1 ? scope.reticleIds[0] : null)
      };
      if (next.scopeId !== rifle.scopeId || next.reticleId !== rifle.reticleId) saveUserRifle({ ...rifle, ...next });
    }
  }

  const scopeTypeShort = (type) => t(`arsenal.scopeTypeShort.${type}`);
  const formatZoom = (v) => String(Number(v.toFixed(2)) + 0);
  const zoomText = (min, max, variable) => (variable ? `${formatZoom(min)}–${formatZoom(max)}×` : `${formatZoom(min)}×`);

  function scopeSummary(scope) {
    const unitLabel = (CLICK_UNITS.find((u) => u.unit === scope.clickUnit) || CLICK_UNITS[0]).label;
    return t('arsenal.scopeSummary', {
      type: scopeTypeShort(scope.type),
      zoom: zoomText(scope.magnificationMin, scope.magnificationMax, isVariableScope(scope)),
      click: `${clickValueInUnit(scope.clickVerticalRad, scope.clickUnit)} ${unitLabel}`,
      count: scope.reticleIds.length
    });
  }

  function renderScopes() {
    clear(scopesListEl);
    scopeRows.clear();
    const scopes = loadUserScopes();
    if (scopes.length === 0) scopesListEl.appendChild(el('p', { class: 'hint', i18n: 'arsenal.noScopes' }));
    const labels = disambiguateByName(scopes);
    for (const scope of scopes) {
      const modifiedLabel = lastModifiedLabel(scope);
      const editButton = el('button', { class: 'secondary', i18n: 'arsenal.editButton' });
      editButton.addEventListener('click', () => openScopeForm(scope.id));
      const deleteButton = el('button', { class: 'secondary', i18n: 'arsenal.deleteButton' });
      deleteButton.addEventListener('click', () => {
        const rifleCount = loadUserRifles().filter((rifle) => rifle.scopeId === scope.id).length;
        const message = rifleCount > 0
          ? t('arsenal.confirmDeleteScopeWithRifles', { name: scope.name, count: rifleCount })
          : t('arsenal.confirmDeleteScope', { name: scope.name });
        if (!confirm(message)) return;
        relinkRifles(scope.id, null);
        deleteUserScope(scope.id);
        refreshLibraryView();
      });
      const saveToFileButton = el('button', { class: 'secondary', i18n: 'arsenal.saveToFileButton' });
      saveToFileButton.addEventListener('click', () => exportSingleScope(scope));
      const unusable = isUsableScope(scope) ? null
        : el('span', { class: 'unusable-badge', title: t('arsenal.scopeUnusableBadgeTitle'), text: t('arsenal.unusableBadge') });
      const row = el('div', { class: 'arsenal-row' }, [
        el('div', { class: 'arsenal-row-info' }, [
          el('strong', { text: labels.get(scope.id) || scope.name }),
          unsavedBadge(scope),
          unusable,
          el('span', { class: 'hint', text: ` — ${scopeSummary(scope)}` }),
          modifiedLabel ? el('div', { class: 'hint' }, [modifiedLabel]) : null
        ]),
        el('div', { class: 'arsenal-row-actions' }, [saveToFileButton, editButton, deleteButton])
      ]);
      scopeRows.set(scope.id, row);
      scopesListEl.appendChild(row);
    }
    scopesListEl.appendChild(scopeAddButton);
  }

  // Add (id null) or edit one of the user's scopes. `prefill`: values for a
  // new one (from a reticle file of 4.3.x).
  function openScopeForm(id, { prefill } = {}) {
    const editing = id ? loadUserScopes().find((s) => s.id === id) : null;
    const form = scopeForm({
      initialValues: prefill || editing || {},
      excludeId: id || undefined,
      reticleChoices: () => ({ arsenal: loadUserReticles(), builtIn: builtInReticles }),
      // Same rule as a rifle's: a name already in the Arsenal is
      // overwritten (the warning says so), and the entry being edited
      // under another name goes.
      onSave: (data) => {
        const collision = findUserScopeByName(opticLabel(data), { excludeId: id || undefined });
        let saved;
        if (collision) {
          saved = saveUserScope({ ...collision, ...data, id: collision.id });
          relinkRifles(collision.id, saved);
          if (id) {
            // The rifles on the scope saved over another go along with it.
            relinkRifles(id, saved);
            deleteUserScope(id);
          }
        } else {
          saved = saveUserScope({ ...editing, ...data, id: id || generateUserId('user-scope') });
          relinkRifles(saved.id, saved);
        }
        refreshLibraryView();
        closeForm(scopeRows.get(saved.id));
      }
    });
    openForm(form, {
      heading: editing ? t('arsenal.editingScope', { name: editing.name }) : t('arsenal.addingScope'),
      prefilled: Boolean(prefill),
      cancelTarget: () => (id ? scopeRows.get(id) : scopeAddButton)
    });
  }

  // Opens a reticle in the Reticle Designer — an Arsenal one to edit, or a
  // new one (null). Unsaved work on another reticle there is asked about
  // first; the same reticle, still open there, is picked up where it was
  // left.
  function openInDesigner(reticle) {
    const target = getReticleTarget();
    const sameOpen = reticle && target.reticleId === reticle.id;
    if (sameOpen) {
      setReticleReturnToArsenal(true);
    } else {
      if (hasUnsavedReticleChanges() && !confirm(t('arsenal.confirmDiscardDesigner'))) return;
      if (reticle) openReticle(reticle, { fromArsenal: true });
      else startNewReticle({ fromArsenal: true });
    }
    location.hash = '#/reticle-designer';
  }

  const reticleAddButton = el('button', { id: 'arsenal-add-reticle', i18n: 'arsenal.addReticleButton' });
  reticleAddButton.addEventListener('click', () => openInDesigner(null));

  function reticleSummary(reticle) {
    const ref = reticle.referenceScope;
    const parts = [scopeTypeShort(ref.type), zoomText(ref.zoomMin, ref.zoomMax, ref.type !== 'fixed')];
    if (reticle.illumination.enabled) parts.push(t('arsenal.reticleIlluminated'));
    return parts.join(' · ');
  }

  // How much of the largest file the Arsenal loads it takes, saved as one
  // file (what Save Library writes with everything ticked), and what takes
  // the space: imported reticle drawings, nearly always. From
  // NEAR_FILE_LIMIT on, a warning says what to do about it.
  const librarySizeEl = el('div', { id: 'arsenal-library-size' });
  let reticleSizes = new Map();
  function renderLibrarySize() {
    clear(librarySizeEl);
    const reticles = loadUserReticles().filter((r) => !r.damaged);
    const sizes = exportSizes({ bullets: loadUserBullets(), rifles: loadUserRifles(), scopes: loadUserScopes(), reticles });
    reticleSizes = sizes.byReticle;
    const share = sizes.total / MAX_FILE_BYTES;
    const params = {
      size: formatBytes(sizes.total),
      limit: formatBytes(MAX_FILE_BYTES),
      free: formatBytes(Math.max(0, MAX_FILE_BYTES - sizes.total)),
      reticles: formatBytes(sizes.reticles),
      rest: formatBytes(sizes.total - sizes.reticles)
    };
    librarySizeEl.appendChild(el('p', { class: 'hint', text: t('arsenal.librarySize', params) }));
    if (share < NEAR_FILE_LIMIT) return;
    const largest = [...reticles].sort((a, b) => sizes.byReticle.get(b.id) - sizes.byReticle.get(a.id)).slice(0, 3)
      .map((r) => `${r.name} (${formatBytes(sizes.byReticle.get(r.id))})`).join(', ');
    librarySizeEl.appendChild(el('p', {
      class: 'hint warning',
      text: t(share > 1 ? 'arsenal.librarySizeOver' : 'arsenal.librarySizeNear', { ...params, largest: largest || '—' })
    }));
  }

  function renderReticles() {
    clear(reticlesListEl);
    renderLibrarySize();
    const reticles = loadUserReticles();
    const scopes = loadUserScopes();
    if (reticles.length === 0) reticlesListEl.appendChild(el('p', { class: 'hint', i18n: 'arsenal.noReticles' }));
    const labels = disambiguateByName(reticles);
    for (const reticle of reticles) {
      const usedBy = scopes.filter((s) => s.reticleIds.includes(reticle.id));
      const modifiedLabel = lastModifiedLabel(reticle);
      const actions = [];
      if (!reticle.damaged) {
        const saveToFileButton = el('button', { class: 'secondary', i18n: 'arsenal.saveToFileButton' });
        saveToFileButton.addEventListener('click', () => exportSingleReticle(reticle));
        const editButton = el('button', { class: 'secondary', i18n: 'arsenal.editButton' });
        editButton.addEventListener('click', () => openInDesigner(reticle));
        actions.push(saveToFileButton, editButton);
      }
      const deleteButton = el('button', { class: 'secondary', i18n: 'arsenal.deleteButton' });
      deleteButton.addEventListener('click', () => {
        const message = usedBy.length > 0
          ? t('arsenal.confirmDeleteReticleWithScopes', { name: reticle.name, count: usedBy.length })
          : t('arsenal.confirmDeleteReticle', { name: reticle.name });
        if (!confirm(message)) return;
        // A scope keeps its other reticles; one left with none becomes
        // unusable on a rifle until it gets another.
        for (const scope of usedBy) {
          const saved = saveUserScope({ ...scope, reticleIds: scope.reticleIds.filter((id) => id !== reticle.id) });
          relinkRifles(scope.id, saved);
        }
        deleteUserReticle(reticle.id);
        refreshLibraryView();
      });
      actions.push(deleteButton);
      const damaged = reticle.damaged
        ? el('span', { class: 'unusable-badge', title: t('arsenal.damagedBadgeTitle'), text: t('arsenal.damagedBadge') })
        : null;
      const info = [
        el('strong', { text: labels.get(reticle.id) || reticle.name }),
        unsavedBadge(reticle),
        damaged
      ];
      if (!reticle.damaged) {
        const size = reticleSizes.has(reticle.id) ? ` · ${formatBytes(reticleSizes.get(reticle.id))}` : '';
        info.push(el('span', { class: 'hint', text: ` — ${reticleSummary(reticle)}${size}` }));
      }
      if (usedBy.length > 0) info.push(el('div', { class: 'hint', text: t('arsenal.reticleUsedBy', { count: usedBy.length }) }));
      if (modifiedLabel) info.push(el('div', { class: 'hint' }, [modifiedLabel]));
      reticlesListEl.appendChild(el('div', { class: 'arsenal-row arsenal-reticle-row' }, [
        reticleThumbnail(reticle, { size: 64, label: reticle.name }),
        el('div', { class: 'arsenal-row-info' }, info),
        el('div', { class: 'arsenal-row-actions' }, actions)
      ]));
    }
    reticlesListEl.appendChild(reticleAddButton);
  }

  // Rifles (with their cartridges and the comparison built from them),
  // Bullets, and Scopes — plain in-page panels under one tab bar, the same
  // hand-rolled section-tabs pattern bc-tools-view.js and
  // hit-probability-view.js use. Save/Load Library and its dialogs stay
  // above the tabs: they cover the whole library, not one tab.
  const tabPanels = {
    rifles: el('div', { id: 'arsenal-tab-rifles' }, [
      comparisonSummaryEl,
      comparisonSectionEl,
      activeRifleCard,
      el('div', { class: 'card' }, [
        el('h2', { i18n: 'arsenal.otherRiflesHeading' }),
        riflesListEl
      ])
    ]),
    bullets: el('div', { id: 'arsenal-tab-bullets' }, [
      el('div', { class: 'card' }, [
        el('h2', { i18n: 'arsenal.bulletsHeading' }),
        bulletsListEl
      ])
    ]),
    scopes: el('div', { id: 'arsenal-tab-scopes' }, [
      el('div', { class: 'card' }, [
        el('div', { class: 'arsenal-tab-actions' }, [saveOpticsButton, loadOpticsButton]),
        librarySizeEl
      ]),
      el('div', { class: 'card' }, [
        el('h2', { i18n: 'arsenal.scopesHeading' }),
        scopesListEl
      ]),
      el('div', { class: 'card' }, [
        el('h2', { i18n: 'arsenal.reticlesHeading' }),
        reticlesListEl
      ])
    ])
  };
  const tabButtons = {};
  for (const tabDef of ARSENAL_TABS) {
    const btn = el('button', { type: 'button', class: 'tab-btn', id: 'arsenal-tab-btn-' + tabDef.key, i18n: tabDef.labelKey });
    btn.addEventListener('click', () => selectTab(tabDef.key));
    tabButtons[tabDef.key] = btn;
  }
  function selectTab(key) {
    lastArsenalTab = key;
    for (const tabDef of ARSENAL_TABS) {
      tabButtons[tabDef.key].className = 'tab-btn' + (tabDef.key === key ? ' active' : '');
      tabPanels[tabDef.key].style.display = tabDef.key === key ? '' : 'none';
    }
    // Rifles and bullets count too, and change on the other tabs.
    if (key === 'scopes') renderLibrarySize();
    // One filter card, moved to the top of whichever list tab is open, so
    // Rifles and Bullets share a single filter state. Scopes has nothing
    // it filters, so it stays out of that tab.
    if (FILTERED_TABS.includes(key)) {
      if (filterCard.parentNode) filterCard.parentNode.removeChild(filterCard);
      tabPanels[key].insertBefore(filterCard, tabPanels[key].firstChild);
    } else if (filterCard.parentNode) {
      filterCard.parentNode.removeChild(filterCard);
    }
  }
  selectTab(takePendingArsenalTab() || lastArsenalTab);

  const listPage = el('div', { id: 'arsenal-list-page' }, [
    el('h1', { i18n: 'arsenal.title' }),
    el('p', { i18n: 'arsenal.intro' }),
    el('div', { class: 'card' }, [
      el('div', { class: 'arsenal-form-actions' }, [saveLibraryButton, loadLibraryButton]),
      fileInput,
      importErrorArea,
      importSummaryArea
    ]),
    exportDialogArea,
    importArea,
    el('div', { class: 'section-tabs arsenal-tabs' }, ARSENAL_TABS.map((tabDef) => tabButtons[tabDef.key])),
    tabPanels.rifles,
    tabPanels.bullets,
    tabPanels.scopes
  ]);
  container.appendChild(el('div', {}, [listPage, formPage]));

  refreshLibraryView();
  renderExportDialog();
  renderImportArea();
  renderComparisonSummary();
  renderComparisonSection();

  // A pending prefill from a tool view's "Add to arsenal" button opens the
  // right form immediately, already filled in — as a brand-new entry, or,
  // when its name already matches one already in the Arsenal, in Edit mode
  // for that existing entry instead (still filled with the fresh
  // Trajectory Table values, not its old stored ones) so Save updates it
  // in place rather than prompting a duplicate-name overwrite. A manual
  // ("Other") bullet/rifle has no name to match against, so it always
  // opens as a new entry.
  if (pendingBulletPrefill) {
    const existing = pendingBulletPrefill.name ? findUserBulletByName(pendingBulletPrefill.name) : null;
    selectTab('bullets');
    openBulletForm(existing ? existing.id : null, { prefill: pendingBulletPrefill });
  }
  if (pendingRiflePrefill) {
    const existing = pendingRiflePrefill.name ? findUserRifleByName(pendingRiflePrefill.name) : null;
    // Only the active rifle is ever edited (see renderActiveRifle()), so a
    // prefill matching an existing *other* rifle activates it first.
    if (existing && existing.id !== activeRifleId) stageRifle(existing);
    selectTab('rifles');
    openRifleForm(existing ? existing.id : null, { prefill: pendingRiflePrefill });
  }
  // Rifle Precision's own "Set as cartridge precision…" picker (see
  // rifle-cartridge-picker.js) names an *existing* rifle+cartridge —
  // unlike the two prefills above, there's no "brand new or matched by
  // name" ambiguity to resolve, just activate it and open its edit form,
  // with the one field this trip is actually about filled in. A cartridge (or its whole rifle) deleted between the
  // picker and landing here is simply not found — nothing to activate,
  // same silent no-op every other stale-reference case in this view gets.
  if (pendingCartridgeActivation) {
    const rifle = loadUserRifles().find((r) => r.id === pendingCartridgeActivation.rifleId);
    const cartridgeExists = rifle && rifle.cartridges.some((c) => c.id === pendingCartridgeActivation.cartridgeId);
    if (cartridgeExists) {
      selectTab('rifles');
      stageRifle(rifle, pendingCartridgeActivation.cartridgeId);
      openCartridgeForm(rifle.id, pendingCartridgeActivation.cartridgeId, {
        precision: { mode: 'own', r50Rad: pendingCartridgeActivation.precisionR50Rad }
      });
    }
  }

  Promise.all([loadBuiltInReticles(), loadBuiltInScopes()]).then(([reticles, scopes]) => {
    builtInReticles = reticles;
    builtInScopes = scopes;
    openedForm?.refreshReticles?.();
    openedForm?.refreshScopes?.();
    renderActiveRifle();
    renderRifles();
  }).catch(() => {
    // built-in optics unavailable — the forms offer the user's own only
  });

  loadCaliberDesignations().then((list) => {
    designations = list;
    refreshLibraryView();
  }).catch(() => {
    // caliber list unavailable — bullet rows just show a raw mm figure instead
  });

  // Commits whatever's currently staged in the "Active rifle" pane to
  // shot-state.js's shared cookie — called by guns-nav.js's own
  // requestGunsDone() right before it navigates away, never directly.
  // Leaves the previously-running configuration untouched (rather than
  // clearing it) when there's nothing usable to commit: no rifle active
  // at all (manual entry / not-in-Arsenal), or the active one has no
  // cartridges — "the previous running configuration is not changed," as
  // asked, not reset to nothing.
  function commitActiveRifleOnDone() {
    const rifle = activeRifleId ? loadUserRifles().find((r) => r.id === activeRifleId) : null;
    if (!rifle || rifle.cartridges.length === 0) return;
    const cartridgeId = rifle.cartridges.some((c) => c.id === activeCartridgeId) ? activeCartridgeId : rifle.cartridges[0].id;
    saveRifleState({ library: { rifleId: rifle.id, cartridgeId } });
  }
  const unregisterArsenalDoneHandler = registerArsenalDoneHandler(commitActiveRifleOnDone);

  return () => {
    unregisterArsenalDoneHandler();
    closeEditForm();
  };
}
