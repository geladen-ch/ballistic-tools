import { registerRoute, startRouter, rerender } from './router.js';
import { initI18n, onLanguageChange } from './i18n.js';
import { CACHE_VERSION, RELEASE_ID } from './version.js';
import { logDiagnostic } from './debug-log.js';
import { attemptAutoRecovery } from './diagnostics.js';
import { mountLanguageSwitcher } from './ui/language-switcher.js';
import { mountDisplayModeSwitch } from './ui/display-mode-switch.js';
import { getDisplayMode, onDisplayModeChange } from './display-mode-prefs.js';
import { onRangeSolverModeChange, onRangeSolverTabChange, isInRangeSolverMode, getRangeSolverTab } from './range-solver-nav.js';
import { onGunsModeChange } from './guns-nav.js';
import { onPlacementModeChange } from './location-placement-nav.js';
import { onMarkingModeChange } from './rifle-precision-nav.js';
import { onEditFormChange } from './edit-form-nav.js';
import { getTheme, onThemeChange } from './range-solver-prefs.js';
import { getUiScale, onUiScaleChange } from './ui-scale-prefs.js';
import { suppressIOSFocusZoom } from './platform.js';
import { mountNavRail } from './ui/nav-rail.js';
import { mountNavTabbar } from './ui/nav-tabbar.js';
import { mountTopbarScroll } from './ui/topbar-scroll.js';
import { mountDialogRoot, isDialogOpen } from './ui/app-dialog.js';
import { checkBootVersionChange, watchForLiveUpdate } from './update-notifications.js';
import { maybeShowStorageNotice } from './storage-notices.js';
import { initLocationLibrary } from './location-library.js';
import { initSyncTriggers } from './sync/auto-sync.js';
import { initChangeHistory } from './sync/change-history.js';
import { initPendingReview } from './sync/pending-review.js';
import { initSyncLog } from './sync/sync-log.js';
import { initAssetState } from './sync/asset-state.js';
import { migrateLegacyLocationStorage } from './location-storage-migration.js';
import { initRiflePrecisionLibrary } from './rifle-precision-library.js';
import { initReticleLibrary } from './reticle-library.js';
import * as homeView from './views/home-view.js';
import * as trajectoryView from './views/trajectory-view.js';
import * as bcToolsView from './views/bc-tools-view.js';
import * as cdMachCurveView from './views/cd-mach-curve-view.js';
import * as hitProbabilityView from './views/hit-probability-view.js';
import * as truingSessionView from './views/truing-session-view.js';
import * as unitConversionView from './views/unit-conversion-view.js';
import * as reticleDesignerView from './views/reticle-designer-view.js';
import * as rangeSolverView from './views/range-solver-view.js';
import * as locationsView from './views/locations-view.js';
import * as locationPlacementView from './views/location-placement-view.js';
import * as riflePrecisionView from './views/rifle-precision-view.js';
import * as riflePrecisionMarkingView from './views/rifle-precision-marking-view.js';
import * as riflePrecisionAnalysisView from './views/rifle-precision-analysis-view.js';
import * as settingsView from './views/settings-view.js';
import { SETTINGS_TABS, settingsTabPath } from './views/settings-view.js';
import * as manualView from './views/manual-view.js';
import * as riflePrecisionManualView from './views/rifle-precision-manual-view.js';
import * as truingSessionManualView from './views/truing-session-manual-view.js';
import * as arsenalManualView from './views/arsenal-manual-view.js';
import * as bcLabradarManualView from './views/bc-labradar-manual-view.js';
import * as backupSyncManualView from './views/backup-sync-manual-view.js';
import * as reticleDesignerManualView from './views/reticle-designer-manual-view.js';
import * as printableCardManualView from './views/printable-card-manual-view.js';
import * as thanksView from './views/thanks-view.js';
import * as releaseHistoryView from './views/release-history-view.js';
import * as featuresView from './views/features-view.js';
import * as categoryView from './views/category-view.js';
import * as gunsView from './views/guns-view.js';

const view = document.getElementById('view');

// Stamped on <html> before anything else mounts, so a forced choice
// (see display-mode-prefs.js) is in place for the very first paint —
// layout.css's own mobile-chrome rules key off these two classes to
// override its automatic viewport-based detection in either direction.
function applyDisplayModeClass(mode) {
  document.documentElement.classList.toggle('force-desktop', mode === 'desktop');
  document.documentElement.classList.toggle('force-mobile', mode === 'mobile');
}
applyDisplayModeClass(getDisplayMode());
onDisplayModeChange(applyDisplayModeClass);

// `range-solver-mode` gates layout.css's mobile-only topbar hiding (and
// reuses the existing mobile-chrome/landscape-vertical rail machinery for
// free) — Range Solver only.
onRangeSolverModeChange((on) => {
  document.documentElement.classList.toggle('range-solver-mode', on);
});

// `range-solver-fire-active` gates the Fire! pane's full-height layout
// (layout.css) — on every chrome, rail or tab bar, since the pane fills
// whatever room it gets. Set from both listeners: entering the mode resets
// the tab to Fire! without notifying tab listeners (range-solver-nav.js).
function applyFireActiveClass() {
  document.documentElement.classList.toggle('range-solver-fire-active', isInRangeSolverMode() && getRangeSolverTab() === 'fire');
}
onRangeSolverModeChange(applyFireActiveClass);
onRangeSolverTabChange(applyFireActiveClass);

// `guns-mode` gates layout.css's desktop-only rail pinning (see
// #app-rail's own sticky rule) — Custom/Arsenal's content can run long
// (manual entry's full field set, a big saved-rifles list), and without
// this the rail would otherwise scroll away with it since #app-body's
// height is normally just whichever sibling (rail or #view) is taller.
onGunsModeChange((on) => {
  document.documentElement.classList.toggle('guns-mode', on);
});

// `placement-mode` gates the full-screen photo takeover (topbar hidden,
// content fills the remaining space) location-placement-view.js needs —
// unlike range-solver-mode's own topbar-hiding above, this applies on
// desktop too: "the image occupies all screen estate, except the
// navigation bar" isn't a mobile-only requirement here.
onPlacementModeChange((on) => {
  document.documentElement.classList.toggle('placement-mode', on);
});

// Same full-screen-photo-takeover idea as placement-mode above, for the
// Rifle Precision Calculator's own marking workflow (see
// rifle-precision-nav.js / rifle-precision-marking-view.js).
onMarkingModeChange((on) => {
  document.documentElement.classList.toggle('rifle-precision-marking-mode', on);
});

// `edit-form-mode` hides the top bar behind a full-page editing form (see
// edit-form-nav.js), leaving only the form, its header and the nav bar.
onEditFormChange((on) => {
  document.documentElement.classList.toggle('edit-form-mode', on);
});

// Theme (see base.css's .theme-dark/.theme-high-contrast-light/.theme-
// high-contrast-dark) is app-wide — applied from the very first paint, not
// just once some view mounts, and re-applied instantly on every Settings
// change via onThemeChange (see range-solver-prefs.js).
const THEME_CLASSES = ['theme-dark', 'theme-high-contrast-light', 'theme-high-contrast-dark'];
function applyThemeClass(nextTheme) {
  document.documentElement.classList.remove(...THEME_CLASSES);
  document.documentElement.classList.add('theme-' + nextTheme);
}
applyThemeClass(getTheme());
onThemeChange(applyThemeClass);

// Interface scale (see ui-scale-prefs.js) — `zoom` on <html> so it
// reaches #app-dialog too (a sibling of #app-shell, not a child), unlike
// a transform scoped to #app-shell which would leave dialogs at 100%.
function applyUiScale(nextScale) {
  const zoom = Number(nextScale) / 100;
  document.documentElement.style.zoom = zoom;
  // base.css divides the safe-area insets by this, so they still clear
  // the status bar and home indicator exactly at any scale.
  document.documentElement.style.setProperty('--ui-zoom', String(zoom));
}
applyUiScale(getUiScale());
onUiScaleChange(applyUiScale);

// See platform.js: stops iOS zooming in on focus of a compact form field.
suppressIOSFocusZoom();

const views = {
  '/': homeView,
  '/trajectory': trajectoryView,
  '/bc-tools': bcToolsView,
  '/cd-mach-curve': cdMachCurveView,
  '/hit-probability': hitProbabilityView,
  '/truing-session': truingSessionView,
  '/unit-conversion': unitConversionView,
  '/reticle-designer': reticleDesignerView,
  '/range-solver': rangeSolverView,
  '/locations': locationsView,
  '/rifle-precision': riflePrecisionView,
  '/settings': settingsView,
  '/manual': manualView,
  '/manual/rifle-precision': riflePrecisionManualView,
  '/manual/truing-session': truingSessionManualView,
  '/manual/arsenal': arsenalManualView,
  '/manual/bc-labradar': bcLabradarManualView,
  '/manual/backup-sync': backupSyncManualView,
  '/manual/reticle-designer': reticleDesignerManualView,
  '/manual/printable-card': printableCardManualView,
  '/thanks': thanksView,
  '/release-history': releaseHistoryView,
  '/features': featuresView
};

// Every view calls t() while building its DOM, so translations must be
// loaded and i18next initialized before the very first mount — otherwise
// the first paint would flash untranslated keys. Locations & Targets' and
// Rifle Precision's in-memory mirrors must be populated the same way:
// their views read the library synchronously inside mount()'s top-level
// body (router.js calls mount() synchronously and expects an immediate
// return, not a Promise), so both mirrors have to be warm before
// startRouter() ever runs, not lazily per-mount.
//
// index.html's #app-boot overlay covers this whole stretch (module graph
// already loaded by the time this line runs, so what's left is the locale
// fetches, the two IndexedDB opens, and the legacy-storage migration) —
// removed the instant the first route mounts below, in `finally` so a
// failure here can't leave it stuck on screen forever instead of
// surfacing the actual error.
const bootStartedAt = performance.now();
logDiagnostic('log', `[boot] starting (${CACHE_VERSION}, ${RELEASE_ID})`);
try {
  // initPendingReview() belongs here for the same reason as the libraries
  // either side of it: its store is read synchronously afterwards (Phase
  // 6's "N items need review" badge), so without this the badge silently
  // reads zero on every load no matter what is actually outstanding, and
  // new conflicts get written against an empty mirror — the whole reason
  // Phase 4 persists them rather than keeping them in memory.
  await Promise.all([
    initI18n(), initLocationLibrary(), initRiflePrecisionLibrary(), initReticleLibrary(), initChangeHistory(), initPendingReview(),
    // The durable sync log. Joins this list rather than initialising lazily so that its
    // boot-time rotation runs once per load, and so lines logged during
    // the rest of boot land in the right place.
    initSyncLog(),
    // What this device knows about each sync-folder photo asset without
    // opening one. writeAssetIfAbsent() reads it synchronously, so it has to be loaded
    // before any sync cycle can publish.
    initAssetState()
  ]);
  // One-time import of any pre-v2.9 localStorage location data left behind
  // by the IndexedDB migration — must run after initLocationLibrary() above,
  // since it needs the mirror populated for id-collision checks. See
  // location-storage-migration.js's own comment.
  await migrateLegacyLocationStorage();

  mountLanguageSwitcher(document.getElementById('app-lang'));
  mountDisplayModeSwitch(document.getElementById('app-display-mode'));
  // The rail (desktop) and tab bar (mobile, see layout.css's breakpoint)
  // both listen for hashchange/language-change themselves — mounted once,
  // never re-mounted by the router the way routed views are.
  mountNavRail(document.getElementById('app-rail'));
  mountNavTabbar(document.getElementById('app-tabbar'));
  mountTopbarScroll(document.getElementById('app-topbar'));
  mountDialogRoot(document.getElementById('app-dialog'));
  // Resumes automatic backup/sync across a reload if the user had both the
  // master toggle and automatic mode on — a no-op otherwise (see
  // sync/auto-sync.js's own comment on why it checks both).
  initSyncTriggers();

  for (const [path, mod] of Object.entries(views)) {
    registerRoute(path, () => mod.mount(view));
  }
  // The category hub pages share one view module, parameterized by group
  // id — see category-view.js.
  registerRoute('/measurement', () => categoryView.mount(view, 'measurement'));
  registerRoute('/analysis', () => categoryView.mount(view, 'analysis'));
  registerRoute('/utilities', () => categoryView.mount(view, 'utilities'));
  // Guns' two tabs (Custom/Arsenal) are the same pattern — one view module,
  // parameterized — see guns-view.js.
  registerRoute('/guns/custom', () => gunsView.mount(view, 'custom'));
  registerRoute('/guns/arsenal', () => gunsView.mount(view, 'arsenal'));
  // Settings' tabs each have their own route (linkable); plain '/settings'
  // (in the table above) opens the tab the user left last.
  for (const tab of SETTINGS_TABS) registerRoute(settingsTabPath(tab.key), () => settingsView.mount(view, tab.key));
  registerRoute('/locations/place', () => locationPlacementView.mount(view));
  registerRoute('/rifle-precision/target', () => riflePrecisionMarkingView.mount(view));
  registerRoute('/rifle-precision/analysis', () => riflePrecisionAnalysisView.mount(view));

  startRouter('/');
  logDiagnostic('log', `[boot] app started at #${location.hash.slice(1) || '/'} (${Math.round(performance.now() - bootStartedAt)}ms)`);
} catch (err) {
  // Nothing in the awaited chain above should actually reject anymore
  // (initI18n/initLocationLibrary/initRiflePrecisionLibrary/
  // migrateLegacyLocationStorage are all deliberately written to degrade
  // instead) — this is a safety net so a regression there, or a genuine
  // bug in the synchronous mounting code below it, is at least visible
  // in the console instead of silently leaving a blank app behind the
  // boot splash.
  logDiagnostic('error', '[boot] app failed to start:', err);
} finally {
  document.getElementById('app-boot')?.remove();
}

// The language switcher lives in the header, so it can fire from any
// page — re-mount whichever view is currently showing so its labels
// update immediately instead of waiting for the next navigation.
onLanguageChange(rerender);

// Wrapped in its own safety net: this all runs as top-level module code
// after the boot try/catch above has already finished, so an uncaught
// exception anywhere in here (e.g. from checkBootVersionChange()'s
// cookie/dialog logic) would otherwise silently abort the rest of this
// module's evaluation — skipping service worker registration below with
// zero trace anywhere, not even in the diagnostics log.
try {
  // "You opened a tab and it's now running a different version than last
  // time" — see update-notifications.js. Awaited (not fire-and-forget)
  // because, on a real version change, it also proactively rebuilds the
  // service worker/cache and reloads — a `true` return means that reload
  // is already in flight, so the rest of this block must be skipped
  // rather than also registering the service worker: doing both would
  // race the reload's own teardown and reliably reproduce the exact
  // "activated but empty cache" state this whole mechanism exists to
  // avoid (confirmed empirically — see checkBootVersionChange()'s own
  // comment). No top-level `return` here: this is still ES module body
  // code, not a function, so an `if` guard is the only option.
  const reloadingForVersionChange = await checkBootVersionChange();
  if (!reloadingForVersionChange) {
    // Best-effort request to be exempted from storage eviction (relevant on
    // iOS Safari, which can clear IndexedDB/localStorage for origins that go
    // unused for a while — this app's location/rifle-precision data lives
    // there). Fire-and-forget: browsers that don't support it, or that just
    // decline, leave nothing for the app to react to either way.
    navigator.storage?.persist?.();

    // iOS only: the "add to Home Screen" notice or the backup reminder —
    // see storage-notices.js. Stands aside for the update dialog, which
    // checkBootVersionChange() above may have just shown; the notice is
    // still due on the next launch.
    try {
      if (!isDialogOpen()) {
        const shown = maybeShowStorageNotice();
        if (shown) logDiagnostic('log', `[boot] storage notice shown: ${shown}`);
      }
    } catch (err) {
      logDiagnostic('error', '[boot] storage notice failed:', err);
    }

    if ('serviceWorker' in navigator) {
      const registerServiceWorker = () => {
        // Logged before the call itself (not just its outcome) so a hang here
        // — register() neither resolving nor rejecting, e.g. a dev server that
        // never completes the response — is distinguishable in diagnostics
        // from this handler never having run at all.
        logDiagnostic('log', '[boot] registering service worker...');
        // type: 'module' so the service worker can `import` bullet-libraries.js
        // directly (same source of truth the app itself uses) instead of
        // needing every bullet's URL listed by hand.
        navigator.serviceWorker.register('./service-worker.js', { type: 'module' })
          // "An update just finished installing while you were sitting in
          // this tab" — see update-notifications.js's own watchForLiveUpdate().
          // Deliberately no auto-reload here anymore: restarting is the
          // user's own choice (that dialog says as much), not something this
          // app forces on them mid-session.
          .then((registration) => {
            logDiagnostic('log', `[boot] service worker registered (scope ${registration.scope})`);
            watchForLiveUpdate(registration);
            // The browser's own implicit update check (normally run on every
            // in-scope navigation) isn't reliable for every launch surface —
            // notably an installed/homescreen PWA on Android, which can stay
            // on a stale worker indefinitely even across a full device
            // reboot, because that entry point never triggers the browser's
            // navigation-driven check the way an ordinary tab does. Calling
            // update() explicitly here, and again whenever the page regains
            // foreground, means this app asks instead of only ever waiting
            // to be told.
            registration.update().catch((err) => {
              logDiagnostic('error', '[boot] service worker update() check failed:', err);
              attemptAutoRecovery(err);
            });
            document.addEventListener('visibilitychange', () => {
              if (document.visibilityState !== 'visible') return;
              registration.update().catch((err) => {
                logDiagnostic('error', '[foreground] service worker update() check failed:', err);
                attemptAutoRecovery(err);
              });
            });
          })
          .catch((err) => {
            // offline support is a nice-to-have, not load-bearing — swallow and
            // move on, but still surface it: a registration failure here means
            // this visit gets zero offline capability, worth knowing about.
            logDiagnostic('error', '[boot] service worker registration failed:', err);
            attemptAutoRecovery(err);
          });
      };
      // This module's own boot above (locale fetches, two IndexedDB opens) is
      // async and can easily take longer than the rest of the page has left
      // to load — by the time execution reaches this line, `load` may well
      // have already fired. Attaching a 'load' listener at that point would
      // silently wait forever for an event that already happened (confirmed
      // in practice: no error, no log line, registration just never occurs).
      // Registering immediately when the document is already complete avoids
      // that race instead of only ever winning it by luck.
      if (document.readyState === 'complete') {
        registerServiceWorker();
      } else {
        window.addEventListener('load', registerServiceWorker);
      }
    }
  }
} catch (err) {
  // Same rationale as the boot block's own catch above: surface it in
  // diagnostics instead of leaving service worker registration silently
  // skipped with no trace.
  logDiagnostic('error', '[boot] post-boot setup failed (service worker may not have been registered):', err);
}
