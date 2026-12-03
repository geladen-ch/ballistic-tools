// The desktop navigation rail: Home, the three collapsible tool groups
// (Analysis/Measurement/Utilities), then Shooting (a direct link, not an accordion
// — see ACCORDION_GROUPS below), then Guns/Settings/Manual pinned (see
// nav-tools.js's own PINNED). Has two
// widths — expanded (names + one-line descriptions) and collapsed
// (icons only, with a flyout reproducing the same list on demand) — see
// nav-prefs.js for what's persisted across reloads and what isn't.
//
// Every interactive bit here is a plain button/link with an explicit
// click handler, not native <details>/<summary> — this app's own click-
// driven convention (see checkbox/select handlers throughout src/ui/),
// and the only way this stays exercisable by the fake-DOM test harness,
// which has no native disclosure-widget behavior to fall back on.
//
// While Guns is open, the whole rail is replaced by Done + Custom/Arsenal
// (see buildGunsMode() below and guns-nav.js) — mirrored exactly on the
// mobile tab bar. Range Solver (see buildRangeSolverMode() below and
// range-solver-nav.js) is the same "focused mode" idea a second time, with
// its own Fire!/Atmosphere/Guns/Location/Layout/Exit-solver control
// instead.
import { el, clear } from '../dom.js';
import { t, onLanguageChange } from '../i18n.js';
import { GROUPS, PINNED, toolsInGroup, isSettingsPath } from '../nav-tools.js';
import { isRailCollapsed, setRailCollapsed, isGroupOpen, setGroupOpen } from '../nav-prefs.js';
import { openRangeSolverGunPicker } from './range-solver/gun-picker.js';
import { openRangeSolverLocationPicker } from './range-solver/location-picker.js';
import { openFireConfigDialog } from './range-solver/fire-config-dialog.js';
import { isInGunsMode, onGunsModeChange, requestGunsDone, resolveGunsDestination, goToGuns } from '../guns-nav.js';
import {
  isInRangeSolverMode, onRangeSolverModeChange,
  getRangeSolverTab, onRangeSolverTabChange, setRangeSolverTab
} from '../range-solver-nav.js';
import { isInLocationsMode, onLocationsModeChange, requestLocationsDone, interceptLocationsLink } from '../locations-nav.js';
import {
  isInPlacementMode, onPlacementModeChange, requestZoomIn, requestZoomOut, requestDone
} from '../location-placement-nav.js';
import {
  isInMarkingMode, onMarkingModeChange,
  requestZoomIn as requestMarkingZoomIn, requestZoomOut as requestMarkingZoomOut, requestDone as requestMarkingDone
} from '../rifle-precision-nav.js';
import { isEditFormOpen, onEditFormChange, requestEditConfirm, requestEditCancel } from '../edit-form-nav.js';
import { statusChip } from './status-chip.js';
import {
  homeIcon, measurementIcon, analysisIcon, utilitiesIcon, arsenalIcon, gunsIcon, editIcon, checkIcon, cancelIcon,
  settingsIcon, manualIcon, chevronIcon, collapseIcon, targetIcon, atmosphereIcon, exitIcon, locationIcon, layoutIcon,
  zoomInIcon, zoomOutIcon
} from './nav-icons.js';

const GROUP_ICON = { measurement: measurementIcon, analysis: analysisIcon, utilities: utilitiesIcon };
// Guns isn't looked up here — its icon is used directly by
// gunsPinnedLink()/collapsedGunsLink() below, which build its whole link
// differently (source-aware routing) rather than going through the
// generic pinnedLink()/collapsedIconLink() this map serves.
const PINNED_ICON = { settings: settingsIcon, manual: manualIcon };
// Only Analysis/Measurement/Utilities get the expand-then-pick-one accordion
// treatment below (groupAccordion()/collapsedGroupItem()) — Shooting is
// also a GROUPS entry (so Home's own groupSection() can list it as a
// card, see home-view.js), but with exactly one tool an accordion would
// just add an extra click before reaching it; buildExpanded()/
// buildCollapsed() render it as a flat link instead, via the same
// pinnedLink()/collapsedIconLink() a PINNED entry would use.
const ACCORDION_GROUPS = [GROUPS.analysis, GROUPS.measurement, GROUPS.utilities];

function currentPath() {
  const hash = location.hash || '';
  return hash.slice(1) || '/';
}

export function mountNavRail(container) {
  // Which collapsed-rail flyout (if any) is open — ephemeral, not
  // persisted like the expanded rail's own group open/closed state:
  // navigating or switching language closes it, same as clicking away.
  let openFlyoutGroupId = null;

  function render() {
    clear(container);
    if (isEditFormOpen()) {
      container.className = 'app-rail edit-form-mode';
      container.appendChild(buildEditFormMode());
      return;
    }
    if (isInGunsMode()) {
      container.className = 'app-rail guns-mode';
      container.appendChild(buildGunsMode());
      return;
    }
    if (isInRangeSolverMode()) {
      container.className = 'app-rail range-solver-mode';
      container.appendChild(buildRangeSolverMode());
      return;
    }
    if (isInPlacementMode()) {
      container.className = 'app-rail placement-mode';
      container.appendChild(buildPlacementMode());
      return;
    }
    if (isInMarkingMode()) {
      container.className = 'app-rail rp-marking-mode';
      container.appendChild(buildMarkingMode());
      return;
    }
    if (isInLocationsMode()) {
      container.className = 'app-rail locations-mode';
      container.appendChild(buildLocationsMode());
      return;
    }
    const collapsed = isRailCollapsed();
    container.className = 'app-rail' + (collapsed ? ' collapsed' : '');
    container.appendChild(collapsed ? buildCollapsed() : buildExpanded());
  }

  // Replaces the whole rail — Guns' own included — while a full-page
  // editing form is open (see edit-form-nav.js).
  function buildEditFormMode() {
    const confirmBtn = el('button', { type: 'button', class: 'done-btn' }, [checkIcon(13), el('span', { i18n: 'common.confirmButton' })]);
    confirmBtn.addEventListener('click', () => requestEditConfirm());
    const cancelBtn = el('button', { type: 'button', class: 'done-btn' }, [cancelIcon(13), el('span', { i18n: 'common.cancelButton' })]);
    cancelBtn.addEventListener('click', () => requestEditCancel());
    return el('nav', { class: 'rail-inner rail-edit-form-mode' }, [confirmBtn, cancelBtn]);
  }

  // Replaces the whole rail while Guns is open (see guns-nav.js) — the
  // rest of the app's nav (Home, other tools) is reached again only after
  // Done, the same "focused mode" both platforms share (see
  // nav-tabbar.js's own guns-mode build).
  function buildGunsMode() {
    const path = currentPath();
    const doneBtn = el('button', { type: 'button', class: 'done-btn' }, [checkIcon(13), el('span', { i18n: 'guns.doneButton' })]);
    doneBtn.addEventListener('click', () => {
      requestGunsDone('/trajectory');
    });
    const customLink = el('a', {
      href: '#/guns/custom',
      class: 'guns-tab' + (path === '/guns/custom' ? ' active' : '')
    }, [editIcon(13), el('span', { i18n: 'guns.customTab' })]);
    const arsenalLink = el('a', {
      href: '#/guns/arsenal',
      class: 'guns-tab' + (path === '/guns/arsenal' ? ' active' : '')
    }, [arsenalIcon(13), el('span', { i18n: 'guns.arsenalTab' })]);
    return el('nav', { class: 'rail-inner rail-guns-mode' }, [doneBtn, customLink, arsenalLink]);
  }

  // Replaces the whole rail while Range Solver is open (see range-solver-
  // nav.js). Fire!/Atmosphere are in-place panes (not routes), so they
  // call setRangeSolverTab() rather than changing location.hash; Guns,
  // Location and Layout open modals (range-solver/gun-picker.js,
  // location-picker.js, fire-config-dialog.js) and carry no active state;
  // Exit solver always returns to Home (no return-path tracking — unlike
  // Guns' Done, Range Solver doesn't remember where it was opened from).
  function buildRangeSolverMode() {
    const active = getRangeSolverTab();
    const tabButton = (tab, iconFn, labelKey) => {
      const btn = el('button', {
        type: 'button',
        class: 'guns-tab' + (tab === active ? ' active' : '')
      }, [iconFn(13), el('span', { i18n: labelKey })]);
      btn.addEventListener('click', () => setRangeSolverTab(tab));
      return btn;
    };
    const modalButton = (iconFn, labelKey, open) => {
      const btn = el('button', { type: 'button', class: 'guns-tab' }, [iconFn(13), el('span', { i18n: labelKey })]);
      btn.addEventListener('click', () => open());
      return btn;
    };
    const exitBtn = el('button', { type: 'button', class: 'done-btn' }, [exitIcon(13), el('span', { i18n: 'rangeSolver.exitSolver' })]);
    exitBtn.addEventListener('click', () => {
      location.hash = '#/';
    });
    return el('nav', { class: 'rail-inner rail-range-solver-mode' }, [
      tabButton('fire', targetIcon, 'rangeSolver.navFire'),
      tabButton('atmosphere', atmosphereIcon, 'rangeSolver.navAtmosphere'),
      modalButton(gunsIcon, 'nav.guns', openRangeSolverGunPicker),
      modalButton(locationIcon, 'rangeSolver.navLocation', openRangeSolverLocationPicker),
      modalButton(layoutIcon, 'rangeSolver.navConfiguration', openFireConfigDialog),
      exitBtn
    ]);
  }

  // Replaces the whole rail while Locations management is open (see
  // locations-nav.js) — a single Done, same "focused mode" idea as Guns/
  // Range Solver above, just with nothing to switch between.
  function buildLocationsMode() {
    const doneBtn = el('button', { type: 'button', class: 'done-btn' }, [checkIcon(13), el('span', { i18n: 'guns.doneButton' })]);
    doneBtn.addEventListener('click', () => requestLocationsDone());
    return el('nav', { class: 'rail-inner rail-locations-mode' }, [doneBtn]);
  }

  // Replaces the whole rail while the full-screen placement/picker route
  // is open (see location-placement-nav.js) — Zoom In/Zoom Out replace
  // pinching for precision on non-touch devices; Done reaches into
  // whichever view is mounted (to commit, in placement mode) before
  // navigating back to wherever it was opened from.
  function buildPlacementMode() {
    const zoomInBtn = el('button', { type: 'button', class: 'guns-tab' }, [zoomInIcon(13), el('span', { i18n: 'rangeSolverLocations.zoomInButton' })]);
    zoomInBtn.addEventListener('click', () => requestZoomIn());
    const zoomOutBtn = el('button', { type: 'button', class: 'guns-tab' }, [zoomOutIcon(13), el('span', { i18n: 'rangeSolverLocations.zoomOutButton' })]);
    zoomOutBtn.addEventListener('click', () => requestZoomOut());
    const doneBtn = el('button', { type: 'button', class: 'done-btn' }, [checkIcon(13), el('span', { i18n: 'guns.doneButton' })]);
    doneBtn.addEventListener('click', () => requestDone());
    return el('nav', { class: 'rail-inner rail-placement-mode' }, [zoomInBtn, zoomOutBtn, doneBtn]);
  }

  // Replaces the whole rail while the Rifle Precision Calculator's own
  // full-screen marking route is open (see rifle-precision-nav.js) —
  // same shape as buildPlacementMode() just above, reusing its exact
  // zoom/done icons and i18n strings (Zoom In/Out/Done read the same
  // regardless of which full-screen photo workflow is open).
  function buildMarkingMode() {
    const zoomInBtn = el('button', { type: 'button', class: 'guns-tab' }, [zoomInIcon(13), el('span', { i18n: 'rangeSolverLocations.zoomInButton' })]);
    zoomInBtn.addEventListener('click', () => requestMarkingZoomIn());
    const zoomOutBtn = el('button', { type: 'button', class: 'guns-tab' }, [zoomOutIcon(13), el('span', { i18n: 'rangeSolverLocations.zoomOutButton' })]);
    zoomOutBtn.addEventListener('click', () => requestMarkingZoomOut());
    const doneBtn = el('button', { type: 'button', class: 'done-btn' }, [checkIcon(13), el('span', { i18n: 'guns.doneButton' })]);
    doneBtn.addEventListener('click', () => requestMarkingDone());
    return el('nav', { class: 'rail-inner rail-rp-marking-mode' }, [zoomInBtn, zoomOutBtn, doneBtn]);
  }

  function pinnedLink(path, nameKey, iconFn, currentP) {
    return el('a', {
      href: '#' + path,
      class: 'rail-item' + (currentP === path || (path === '/settings' && isSettingsPath(currentP)) ? ' current' : '')
    }, [iconFn(16), el('span', { text: t(nameKey) })]);
  }

  // Guns is the one pinned entry that doesn't go to a fixed path — same
  // source-aware routing as the "Change" button on a rifle summary (see
  // guns-nav.js's resolveGunsDestination/goToGuns): Custom or Arsenal,
  // whichever matches the currently active rifle, recording wherever this
  // was clicked from so Done comes back here. The href is still a real
  // (best-effort) link for hover/right-click; the click handler
  // recomputes and wins so it's never stale between renders.
  function gunsPinnedLink(currentP) {
    const link = el('a', {
      href: '#' + resolveGunsDestination(),
      class: 'rail-item' + (currentP.startsWith('/guns/') ? ' current' : '')
    }, [gunsIcon(16), el('span', { text: t('nav.guns') })]);
    link.addEventListener('click', (e) => {
      e.preventDefault();
      goToGuns();
    });
    return link;
  }

  function toolRow(tool) {
    return el('div', { class: 'row' }, [
      el('span', { class: 'name', text: t(tool.nameKey) }),
      ...statusChip(tool)
    ]);
  }

  function toolItem(tool, currentP) {
    const inner = [toolRow(tool), el('div', { class: 'desc', text: t(tool.descKey) })];
    if (tool.path) {
      const link = el('a', {
        href: '#' + tool.path,
        class: 'rail-tool' + (currentP === tool.path ? ' active' : '')
      }, inner);
      return tool.id === 'locations' ? interceptLocationsLink(link) : link;
    }
    return el('div', { class: 'rail-tool disabled', 'aria-disabled': 'true' }, inner);
  }

  function flyoutItem(tool, currentP) {
    const inner = [toolRow(tool), el('div', { class: 'desc', text: t(tool.descKey) })];
    if (tool.path) {
      const link = el('a', {
        href: '#' + tool.path,
        class: 'flyout-item' + (currentP === tool.path ? ' active' : '')
      }, inner);
      return tool.id === 'locations' ? interceptLocationsLink(link) : link;
    }
    return el('div', { class: 'flyout-item disabled', 'aria-disabled': 'true' }, inner);
  }

  function collapseControl(collapsed) {
    const btn = el('button', {
      type: 'button',
      id: 'rail-collapse-toggle',
      class: 'rail-collapse-btn',
      title: t(collapsed ? 'nav.expandRail' : 'nav.collapseRail')
    }, [
      collapseIcon(15, collapsed),
      collapsed ? null : el('span', { i18n: 'nav.collapseRail' })
    ]);
    btn.addEventListener('click', () => {
      setRailCollapsed(!collapsed);
      openFlyoutGroupId = null;
      render();
    });
    return el('div', { class: 'rail-bottom' }, [btn]);
  }

  // ---- expanded ----

  function groupAccordion(group, currentP) {
    const open = isGroupOpen(group.id);
    const summary = el('button', {
      type: 'button',
      class: 'rail-group-summary',
      'aria-expanded': String(open)
    }, [
      GROUP_ICON[group.id](14),
      el('span', { text: t(group.nameKey) }),
      el('span', { class: 'chev' + (open ? ' open' : '') }, [chevronIcon(9)])
    ]);
    summary.addEventListener('click', () => {
      setGroupOpen(group.id, !open);
      render();
    });

    const wrapper = el('div', { class: `rail-group ${group.id}` + (open ? ' open' : '') }, [summary]);
    if (open) {
      const sub = el('div', { class: 'rail-sub' });
      for (const tool of toolsInGroup(group.id)) sub.appendChild(toolItem(tool, currentP));
      wrapper.appendChild(sub);
    }
    return wrapper;
  }

  function buildExpanded() {
    const path = currentPath();
    const inner = el('nav', { class: 'rail-inner' });
    inner.appendChild(pinnedLink('/', 'nav.home', homeIcon, path));
    for (const group of ACCORDION_GROUPS) inner.appendChild(groupAccordion(group, path));
    inner.appendChild(pinnedLink(GROUPS.shooting.path, GROUPS.shooting.nameKey, targetIcon, path));
    for (const p of PINNED) inner.appendChild(p.id === 'guns' ? gunsPinnedLink(path) : pinnedLink(p.path, p.nameKey, PINNED_ICON[p.icon], path));
    inner.appendChild(collapseControl(false));
    return inner;
  }

  // ---- collapsed ----

  function collapsedIconLink(path, nameKey, iconFn, currentP) {
    return el('a', {
      href: '#' + path,
      class: 'rail-c-item' + (currentP === path || (path === '/settings' && isSettingsPath(currentP)) ? ' current' : ''),
      title: t(nameKey)
    }, [iconFn(18)]);
  }

  // Collapsed-rail counterpart of gunsPinnedLink() above — same
  // source-aware routing, icon-only.
  function collapsedGunsLink(currentP) {
    const link = el('a', {
      href: '#' + resolveGunsDestination(),
      class: 'rail-c-item' + (currentP.startsWith('/guns/') ? ' current' : ''),
      title: t('nav.guns')
    }, [gunsIcon(18)]);
    link.addEventListener('click', (e) => {
      e.preventDefault();
      goToGuns();
    });
    return link;
  }

  function collapsedGroupItem(group, currentP) {
    const isOpen = openFlyoutGroupId === group.id;
    const groupHasActive = toolsInGroup(group.id).some((tool) => tool.path === currentP);
    const btn = el('button', {
      type: 'button',
      class: `rail-c-item ${group.id}` + (groupHasActive ? ' current' : '') + (isOpen ? ' group-open' : ''),
      title: t(group.nameKey),
      'aria-expanded': String(isOpen)
    }, [GROUP_ICON[group.id](18)]);
    btn.addEventListener('click', () => {
      openFlyoutGroupId = isOpen ? null : group.id;
      render();
    });

    const wrapper = el('div', { class: 'rail-c-group-wrap' }, [btn]);
    if (isOpen) {
      const flyout = el('div', { class: 'flyout' }, [el('div', { class: 'flyout-head', text: t(group.nameKey) })]);
      for (const tool of toolsInGroup(group.id)) flyout.appendChild(flyoutItem(tool, currentP));
      wrapper.appendChild(flyout);
    }
    return wrapper;
  }

  function buildCollapsed() {
    const path = currentPath();
    const inner = el('nav', { class: 'rail-inner-c' });
    inner.appendChild(collapsedIconLink('/', 'nav.home', homeIcon, path));
    for (const group of ACCORDION_GROUPS) inner.appendChild(collapsedGroupItem(group, path));
    inner.appendChild(collapsedIconLink(GROUPS.shooting.path, GROUPS.shooting.nameKey, targetIcon, path));
    for (const p of PINNED) inner.appendChild(p.id === 'guns' ? collapsedGunsLink(path) : collapsedIconLink(p.path, p.nameKey, PINNED_ICON[p.icon], path));
    inner.appendChild(collapseControl(true));
    return inner;
  }

  render();
  onLanguageChange(render);
  onGunsModeChange(render);
  onRangeSolverModeChange(render);
  onRangeSolverTabChange(render);
  onLocationsModeChange(render);
  onPlacementModeChange(render);
  onMarkingModeChange(render);
  onEditFormChange(render);
  window.addEventListener('hashchange', render);
  return { render };
}
