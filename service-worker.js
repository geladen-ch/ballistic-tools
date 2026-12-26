// Network-first app shell for offline use: every GET tries the network
// first and refreshes the cache with whatever comes back, falling back to
// the cache only when the network is unreachable. This app has no
// cache-busting filenames (zero build step), so a cache-first strategy
// means any staleness — a browser's SW update check landing at an
// inconvenient time, a page that's been open since before an edit — is
// stuck until the *next* service worker version fully installs and
// activates, which itself depends on browser-controlled timing this file
// can't force. Network-first sidesteps that whole dependency: as long as
// the network is reachable, the response is always what's actually on
// disk right now, no update handshake required. Offline support still
// works via the cache fallback and the CACHE_VERSION precache below.
//
// This is a module-type worker (registered with { type: 'module' } in
// app.js) specifically so it can import the bullet library registry
// directly — see BULLET_LIBRARIES below — instead of every bullet's URL
// having to be listed here by hand.
// The browser's SW update check byte-compares this file's own script
// text only — never what it imports — so a change confined to
// version.js's CACHE_VERSION alone won't be noticed by an already-open
// tab. Editing this file directly (even just a comment, like this one)
// is what actually triggers that detection.
import { BULLET_LIBRARIES } from './src/bullets/bullet-libraries.js';
import { RIFLE_IDS } from './src/rifles/rifle-catalog.js';
import { SCOPE_IDS } from './src/scopes/scope-catalog.js';
import { RETICLE_IDS } from './src/reticles/reticle-catalog.js';
import { CACHE_VERSION } from './src/version.js';

const CACHE_NAME = `ballistics-tools-${CACHE_VERSION}`;

const APP_SHELL_URLS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './LICENSE',
  './app-icons/icon.svg',
  './app-icons/icon-safe.svg',
  './app-icons/apple-touch-icon.png',
  './app-icons/icon-192.png',
  './app-icons/icon-512.png',
  './app-icons/icon-maskable-512.png',
  './src/app.js',
  './src/router.js',
  './src/dom.js',
  './src/pool.js',
  './src/units.js',
  './src/quantity.js',
  './src/display-units.js',
  './src/legacy-units.js',
  './src/record-codec.js',
  './src/versioned-cookie.js',
  './src/prefs.js',
  './src/settings-tab-prefs.js',
  './src/cookies.js',
  './src/table-columns.js',
  './src/trajectory-columns.js',
  './src/trajectory-state.js',
  './src/printable-card-state.js',
  './src/gun-names.js',
  './src/comparison-state.js',
  './src/cd-mach-curve-state.js',
  './src/labradar/track-parse.js',
  './src/labradar/zip-batch.js',
  './src/drag-model-prefs.js',
  './src/zero-spin-drift-prefs.js',
  './src/nav-tools.js',
  './src/nav-prefs.js',
  './src/display-mode-prefs.js',
  './src/range-solver-nav.js',
  './src/range-solver-state.js',
  './src/range-solver-prefs.js',
  './src/range-solver-fire-config.js',
  './src/ui-scale-prefs.js',
  './src/range-card-row-count-prefs.js',
  './src/hit-probability-prefs.js',
  './src/hit-probability-state.js',
  './src/truing-session-state.js',
  './src/version.js',
  './src/debug-log.js',
  './src/svg.js',
  './src/bullets.js',
  './src/bullets/bullet-libraries.js',
  './src/bullets/geladen/catalog.js',
  './src/bullets/lapua-cd/catalog.js',
  './src/bullets/hornady-reverse/catalog.js',
  './src/bullets/swiss-p/catalog.js',
  './src/bullets/berger-reverse/catalog.js',
  './src/bullets/sierra-reverse/catalog.js',
  './src/bullets/berger-published/catalog.js',
  './src/bullets/lapua-reverse/catalog.js',
  './src/rifles.js',
  './src/rifles/rifle-catalog.js',
  './src/scopes.js',
  './src/scopes/scope-catalog.js',
  './src/scope-record.js',
  './src/rifle-optic.js',
  './src/reticles.js',
  './src/reticles/reticle-catalog.js',
  './src/reticle-library.js',
  './src/library-prefs.js',
  './src/bullet-library-prefs.js',
  './src/spin-drift-prefs.js',
  './src/earth-effects-prefs.js',
  './src/update-notification-prefs.js',
  './src/troubleshooting-prefs.js',
  './src/update-notifications.js',
  './src/platform.js',
  './src/backup-reminder-state.js',
  './src/install-notice-prefs.js',
  './src/storage-notices.js',
  './src/release-history.js',
  './src/csv-prefs.js',
  './src/wind-dial-prefs.js',
  './src/csv-export.js',
  './src/download.js',
  './src/format-bytes.js',
  './src/chart-svg-export.js',
  './src/shot-state.js',
  './src/guns-nav.js',
  './src/edit-form-nav.js',
  './src/user-library.js',
  './src/backup-sync-prefs.js',
  './src/arsenal-prefill.js',
  './src/arsenal-clone.js',
  './src/arsenal-export.js',
  './src/zero-donor.js',
  './src/db.js',
  './src/db-schema.js',
  './src/data-url.js',
  './src/sync/asset-cleanup.js',
  './src/sync/asset-state.js',
  './src/sync/device-deletion.js',
  './src/sync/duplicate-bundles.js',
  './src/sync/device-id.js',
  './src/sync/device-name.js',
  './src/sync/device-registry.js',
  './src/sync/backup-bundle.js',
  './src/sync/fs-folder.js',
  './src/sync/merge.js',
  './src/sync/revision.js',
  './src/sync/pending-review.js',
  './src/sync/disambiguate-by-name.js',
  './src/sync/write-hooks.js',
  './src/sync/sync-log.js',
  './src/sync/auto-sync.js',
  './src/sync/synced-libraries.js',
  './src/sync/manual-sync.js',
  './src/sync/last-sync-status.js',
  './src/sync/change-history.js',
  './src/sync/record-type-labels.js',
  './src/sync/photo-storage-prefs.js',
  './src/sync/photo-assets.js',
  './src/location-library.js',
  './src/location-export.js',
  './src/location-photo.js',
  './src/location-target-order.js',
  './src/location-placement-nav.js',
  './src/location-storage-migration.js',
  './src/locations-nav.js',
  './src/location-activation.js',
  './src/rifle-precision-library.js',
  './src/rifle-precision-nav.js',
  './src/rifle-precision-photo-export.js',
  './src/rifle-precision-analysis-state.js',
  './src/rifle-precision-export.js',
  './src/rifle-precision-overview-geometry.js',
  './src/diagnostics.js',
  './src/i18n.js',
  './src/styles/base.css',
  './src/styles/layout.css',
  './src/vendor/chartist/index.js',
  './src/vendor/chartist/index.css',
  './src/vendor/temml/temml.mjs',
  './src/vendor/temml/Temml-Local.css',
  './src/vendor/temml/Temml.woff2',
  './src/ui/field-validity.js',
  './src/ui/unit-field.js',
  './src/ui/dope-format.js',
  './src/ui/precision-preset-field.js',
  './src/ui/preset-keys.js',
  './src/ui/rifle-precision-inputs.js',
  './src/ui/full-auto-inputs.js',
  './src/ui/truing-session/certainty-picker.js',
  './src/ui/truing-session/entry-gate.js',
  './src/ui/truing-session/range-grading.js',
  './src/ui/truing-session/prepare-compute.js',
  './src/ui/truing-session/prepare-planner.js',
  './src/ui/truing-session/shoot-panel.js',
  './src/ui/truing-session/plausibility.js',
  './src/ui/truing-session/conclusion.js',
  './src/ui/truing-session/session-model.js',
  './src/ui/truing-session/recheck-prompt.js',
  './src/ui/truing-session/conditions.js',
  './src/ui/truing-session/units.js',
  './src/ui/truing-session/fit-units.js',
  './src/ui/language-switcher.js',
  './src/ui/display-mode-switch.js',
  './src/ui/muzzle-velocity-temp-field.js',
  './src/ui/scope-clicks-field.js',
  './src/ui/column-toggles.js',
  './src/ui/zoom-range-slider.js',
  './src/ui/zoom-ring-slider.js',
  './src/ui/zoom-gestures.js',
  './src/ui/wind-direction-dial.js',
  './src/ui/inline-number-field.js',
  './src/ui/gps-button.js',
  './src/ui/wind-control.js',
  './src/ui/photo-picker-button.js',
  './src/ui/angle-meter/clinometer.js',
  './src/ui/angle-meter/calibration.js',
  './src/ui/angle-meter/calibration-illustration.js',
  './src/ui/angle-meter/speech.js',
  './src/ui/angle-meter/upright.js',
  './src/ui/angle-meter/camera-zoom.js',
  './src/ui/zoom-glyphs.js',
  './src/ui/angle-meter/angle-meter-overlay.js',
  './src/ui/angle-meter/angle-meter-button.js',
  './src/clinometer-availability.js',
  './src/clinometer-calibration-prefs.js',
  './src/wake-lock.js',
  './src/ui/large-stepper-field.js',
  './src/ui/theme-picker.js',
  './src/ui/impact-color-picker.js',
  './src/ui/reticle-overlay-color-picker.js',
  './src/ui/chart-column-select.js',
  './src/ui/download-button.js',
  './src/ui/copy-button.js',
  './src/ui/iso-date.js',
  './src/ui/nav-icons.js',
  './src/ui/nav-rail.js',
  './src/ui/nav-tabbar.js',
  './src/ui/topbar-scroll.js',
  './src/ui/status-chip.js',
  './src/ui/stability-indicator.js',
  './src/ui/app-dialog.js',
  './src/ui/rifle-cartridge-picker.js',
  './src/ui/collapsible-hint.js',
  './src/ui/section.js',
  './src/ui/section-tabs.js',
  './src/ui/sortable-rows.js',
  './src/ui/printable-card/card-panel.js',
  './src/ui/backup-sync-settings.js',
  './src/ui/change-history-settings.js',
  './src/ui/sections/rifle-section.js',
  './src/ui/sections/cartridge-section.js',
  './src/ui/sections/bullet-section.js',
  './src/ui/bullet-library-checkboxes.js',
  './src/ui/sections/atmosphere-section.js',
  './src/ui/sections/guns-summary.js',
  './src/ui/drag-model-select.js',
  './src/ui/velocity-table-parse.js',
  './src/ui/bc-tools/multi-bc-segments.js',
  './src/ui/arsenal/mass-field.js',
  './src/ui/arsenal/caliber-field.js',
  './src/ui/arsenal/bullet-length-field.js',
  './src/ui/arsenal/manufacturer-field.js',
  './src/ui/arsenal/bullet-form.js',
  './src/ui/arsenal/cd-table-parse.js',
  './src/ui/arsenal/cartridge-form.js',
  './src/ui/arsenal/cartridge-precision-field.js',
  './src/ui/arsenal/cartridge-zero-atmosphere-field.js',
  './src/ui/arsenal/rifle-form.js',
  './src/ui/arsenal/scope-form.js',
  './src/ui/arsenal/optics-manufacturer-field.js',
  './src/ui/arsenal/legacy-reticle-form.js',
  './src/ui/labradar/track-list.js',
  './src/ui/labradar/track-chart.js',
  './src/ui/labradar/results-summary.js',
  './src/ui/arsenal/clone-dialog.js',
  './src/ui/arsenal/export-dialog.js',
  './src/ui/arsenal/import-dialog.js',
  './src/ui/image-crop-geometry.js',
  './src/ui/image-cropper.js',
  './src/ui/locations/location-export-dialog.js',
  './src/ui/locations/location-form.js',
  './src/ui/locations/location-import-dialog.js',
  './src/ui/locations/location-photo-field.js',
  './src/ui/locations/location-picker-button.js',
  './src/ui/locations/photo-pin-geometry.js',
  './src/ui/locations/photo-viewport.js',
  './src/ui/locations/target-form.js',
  './src/ui/locations/target-label-visibility.js',
  './src/ui/locations/target-summary.js',
  './src/ui/locations/target-pin-glyphs.js',
  './src/ui/range-solver/target-list.js',
  './src/ui/range-solver/target-image-picker.js',
  './src/ui/range-solver/fire-elements.js',
  './src/ui/range-solver/fire-layout.js',
  './src/ui/range-solver/fire-config-dialog.js',
  './src/ui/range-solver/bdc-trajectories.js',
  './src/ui/range-solver/bdc-callouts.js',
  './src/ui/range-solver/scope-view.js',
  './src/ui/range-solver/gun-picker.js',
  './src/ui/range-solver/location-picker.js',
  './src/ui/rifle-precision/project-form.js',
  './src/ui/rifle-precision/photo-add-flow.js',
  './src/ui/rifle-precision/group-selector.js',
  './src/ui/rifle-precision/svg-text-wrap.js',
  './src/ui/rifle-precision/analysis-diagram.js',
  './src/ui/rifle-precision/diagram-legend.js',
  './src/ui/rifle-precision/marker-style.js',
  './src/ui/rifle-precision/numbers-table.js',
  './src/ui/rifle-precision/confidence-o-meter.js',
  './src/ui/rifle-precision/confidence-gauge-svg.js',
  './src/ui/rifle-precision/hit-probability-slider.js',
  './src/ui/rifle-precision/export-dialog.js',
  './src/ui/rifle-precision/import-dialog.js',
  './src/views/home-view.js',
  './src/views/category-view.js',
  './src/views/guns-view.js',
  './src/views/trajectory-view.js',
  './src/views/bc-tools-view.js',
  './src/views/cd-mach-curve-view.js',
  './src/views/hit-probability-view.js',
  './src/views/truing-session-view.js',
  './src/views/unit-conversion-view.js',
  './src/ui/unit-conversion/conversion-group.js',
  './src/views/reticle-designer-view.js',
  './src/reticle-designer-state.js',
  './src/reticle/angle-units.js',
  './src/reticle/scope.js',
  './src/reticle/sight-picture.js',
  './src/reticle/reticle-zoom.js',
  './src/reticle/bdc-overlay.js',
  './src/reticle/element-types.js',
  './src/reticle/geometry.js',
  './src/reticle/model.js',
  './src/reticle/history.js',
  './src/reticle/file-codec.js',
  './src/reticle/render.js',
  './src/reticle/stored-reticle.js',
  './src/reticle/reticle-record.js',
  './src/reticle/legacy-file.js',
  './src/vendor/reticle-digits/digit-glyphs.js',
  './src/reticle/digit-text.js',
  './src/reticle/svg-import/errors.js',
  './src/reticle/svg-import/xml.js',
  './src/reticle/svg-import/path-data.js',
  './src/reticle/svg-import/extract.js',
  './src/reticle/svg-import/shape.js',
  './src/reticle/svg-import/client.js',
  './src/workers/reticle-import-worker.js',
  './src/ui/reticle-designer/shape-paths.js',
  './src/ui/reticle-designer/element-nodes.js',
  './src/ui/reticle-thumbnail.js',
  './src/ui/reticle-scene.js',
  './src/ui/reticle-designer/svg-import-panel.js',
  './src/ui/reticle-designer/library-insert-panel.js',
  './src/ui/reticle-designer/controller.js',
  './src/ui/reticle-designer/fields.js',
  './src/ui/reticle-designer/element-icons.js',
  './src/ui/reticle-designer/options-pane.js',
  './src/ui/reticle-designer/reticle-view.js',
  './src/ui/reticle-designer/element-palette.js',
  './src/ui/reticle-designer/element-settings.js',
  './src/ui/reticle-designer/element-list.js',
  './src/ui/reticle-designer/scope-section.js',
  './src/views/range-solver-view.js',
  './src/views/locations-view.js',
  './src/views/location-placement-view.js',
  './src/views/rifle-precision-view.js',
  './src/views/rifle-precision-marking-view.js',
  './src/views/rifle-precision-analysis-view.js',
  './src/views/arsenal-view.js',
  './src/views/settings-view.js',
  './src/views/manual-view.js',
  './src/views/rifle-precision-manual-view.js',
  './src/views/truing-session-manual-view.js',
  './src/views/arsenal-manual-view.js',
  './src/views/bc-labradar-manual-view.js',
  './src/views/backup-sync-manual-view.js',
  './src/views/reticle-designer-manual-view.js',
  './src/views/printable-card-manual-view.js',
  './src/views/thanks-view.js',
  './src/views/release-history-view.js',
  './src/views/features-view.js',
  './src/manual-markdown.js',
  './src/manual/en.md',
  './src/manual/fr.md',
  './src/manual/ru.md',
  './src/manual/de.md',
  './src/manual/it.md',
  './src/manual/rifle-precision/en.md',
  './src/manual/rifle-precision/fr.md',
  './src/manual/rifle-precision/ru.md',
  './src/manual/rifle-precision/de.md',
  './src/manual/rifle-precision/it.md',
  './src/manual/truing-session/en.md',
  './src/manual/truing-session/fr.md',
  './src/manual/truing-session/ru.md',
  './src/manual/truing-session/de.md',
  './src/manual/truing-session/it.md',
  './src/manual/arsenal/en.md',
  './src/manual/arsenal/fr.md',
  './src/manual/arsenal/ru.md',
  './src/manual/arsenal/de.md',
  './src/manual/arsenal/it.md',
  './src/manual/bc-labradar/en.md',
  './src/manual/bc-labradar/fr.md',
  './src/manual/bc-labradar/ru.md',
  './src/manual/bc-labradar/de.md',
  './src/manual/bc-labradar/it.md',
  './src/manual/backup-sync/en.md',
  './src/manual/backup-sync/fr.md',
  './src/manual/backup-sync/ru.md',
  './src/manual/backup-sync/de.md',
  './src/manual/backup-sync/it.md',
  './src/manual/reticle-designer/en.md',
  './src/manual/reticle-designer/ru.md',
  './src/manual/reticle-designer/fr.md',
  './src/manual/reticle-designer/de.md',
  './src/manual/reticle-designer/it.md',
  './src/manual/printable-card/en.md',
  './src/manual/printable-card/ru.md',
  './src/manual/printable-card/fr.md',
  './src/manual/printable-card/de.md',
  './src/manual/printable-card/it.md',
  './src/THANKS.md',
  './src/FEATURES.md',
  './src/engine/constants.js',
  './src/engine/drag-tables.js',
  './src/engine/atmosphere.js',
  './src/engine/aero-coefficients.js',
  './src/engine/trajectory-4dof.js',
  './src/engine/trajectory.js',
  './src/engine/bc-estimate.js',
  './src/engine/bc-convert.js',
  './src/engine/bc-segments-cd.js',
  './src/engine/cd-mach-curve.js',
  './src/engine/labradar-clean.js',
  './src/engine/labradar-bc.js',
  './src/engine/stability.js',
  './src/engine/spin-drift.js',
  './src/engine/earth-effects.js',
  './src/engine/effect-contributions.js',
  './src/engine/target-shapes.js',
  './src/engine/dispersion-sources.js',
  './src/engine/truing-session.js',
  './src/engine/single-shot.js',
  './src/engine/rifle-precision-constants.js',
  './src/engine/rifle-precision-stats.js',
  './src/engine/spotter-corrected.js',
  './src/engine/full-auto.js',
  './src/targets.js',
  './src/target-shape.js',
  './src/default-target-prefs.js',
  './src/hit-probability-presets.js',
  './src/full-auto-presets.js',
  './src/typical-condition-errors.js',
  './src/range-solver-hit-probability.js',
  './src/ui/target-shape-picker.js',
  './src/ui/range-solver/scope-target.js',
  './src/ui/range-solver/ellipse-framing.js',
  './src/ui/range-solver/hit-probability-panel.js',
  './src/targets/target-catalog.js',
  './src/targets/custom-target-render.js',
  './src/targets/circle-gong.json',
  './src/targets/circle-gong.js',
  './src/targets/circle-gong-thumb.svg',
  './src/targets/rect-plate.json',
  './src/targets/rect-plate.js',
  './src/targets/rect-plate-thumb.svg',
  './src/targets/issf-300m.json',
  './src/targets/issf-300m.js',
  './src/targets/issf-300m-thumb.svg',
  './src/targets/issf-300m-detail.svg',
  './src/targets/issf-300m-result.svg',
  './src/targets/ch-300m-b4.json',
  './src/targets/ch-300m-b4.js',
  './src/targets/ch-300m-b4-thumb.svg',
  './src/targets/ch-300m-b4-detail.svg',
  './src/targets/ch-300m-b4-result.svg',
  './src/targets/ch-300m-b10.json',
  './src/targets/ch-300m-b10.js',
  './src/targets/ch-300m-b10-thumb.svg',
  './src/targets/ch-300m-b10-detail.svg',
  './src/targets/ch-300m-b10-result.svg',
  './src/targets/ussr-4.json',
  './src/targets/ussr-4.js',
  './src/targets/ussr-4-thumb.svg',
  './src/targets/ussr-4-detail.svg',
  './src/targets/ussr-4-result.svg',
  './src/targets/ussr-5.json',
  './src/targets/ussr-5.js',
  './src/targets/ussr-5-thumb.svg',
  './src/targets/ussr-5-detail.svg',
  './src/targets/ussr-5-result.svg',
  './src/targets/ussr-8.json',
  './src/targets/ussr-8.js',
  './src/targets/ussr-8-thumb.svg',
  './src/targets/ussr-8-detail.svg',
  './src/targets/ussr-8-result.svg',
  './src/targets/ch-campagne-e.json',
  './src/targets/ch-campagne-e.js',
  './src/targets/ch-campagne-e-thumb.svg',
  './src/targets/ch-campagne-e-detail.svg',
  './src/targets/ch-campagne-e-result.svg',
  './src/targets/ch-campagne-f.json',
  './src/targets/ch-campagne-f.js',
  './src/targets/ch-campagne-f-thumb.svg',
  './src/targets/ch-campagne-f-detail.svg',
  './src/targets/ch-campagne-f-result.svg',
  './src/targets/ch-campagne-g.json',
  './src/targets/ch-campagne-g.js',
  './src/targets/ch-campagne-g-thumb.svg',
  './src/targets/ch-campagne-g-detail.svg',
  './src/targets/ch-campagne-g-result.svg',
  './src/targets/ch-campagne-h.json',
  './src/targets/ch-campagne-h.js',
  './src/targets/ch-campagne-h-thumb.svg',
  './src/targets/ch-campagne-h-detail.svg',
  './src/targets/ch-campagne-h-result.svg',
  './src/targets/ch-campagne-k.json',
  './src/targets/ch-campagne-k.js',
  './src/targets/ch-campagne-k-thumb.svg',
  './src/targets/ch-campagne-k-detail.svg',
  './src/targets/ch-campagne-k-result.svg',
  './src/targets/ch-nttc-score.json',
  './src/targets/ch-nttc-score.js',
  './src/targets/ch-nttc-score-thumb.svg',
  './src/targets/ch-nttc-score-detail.svg',
  './src/targets/ch-nttc-score-result.svg',
  './src/targets/square-2m.json',
  './src/targets/square-2m.js',
  './src/targets/square-2m-thumb.svg',
  './src/targets/square-2m-detail.svg',
  './src/targets/square-2m-result.svg',
  './src/targets/killer-tubby.json',
  './src/targets/killer-tubby.js',
  './src/targets/killer-tubby-thumb.svg',
  './src/targets/killer-tubby-detail.svg',
  './src/targets/killer-tubby-result.svg',
  './src/targets/el-intendente.json',
  './src/targets/el-intendente.js',
  './src/targets/el-intendente-thumb.svg',
  './src/targets/el-intendente-detail.svg',
  './src/targets/el-intendente-result.svg',
  './src/targets/ipsc-popper.json',
  './src/targets/ipsc-popper.js',
  './src/targets/ipsc-popper-thumb.svg',
  './src/targets/ipsc-popper-detail.svg',
  './src/targets/ipsc-popper-result.svg',
  './src/targets/ipsc-popper-mini.json',
  './src/targets/ipsc-popper-mini.js',
  './src/targets/ipsc-popper-mini-thumb.svg',
  './src/targets/ipsc-popper-mini-detail.svg',
  './src/targets/ipsc-popper-mini-result.svg',
  './src/targets/ipsc-target.json',
  './src/targets/ipsc-target.js',
  './src/targets/ipsc-target-thumb.svg',
  './src/targets/ipsc-target-detail.svg',
  './src/targets/ipsc-target-result.svg',
  './src/targets/ipsc-target-mini.json',
  './src/targets/ipsc-target-mini.js',
  './src/targets/ipsc-target-mini-thumb.svg',
  './src/targets/ipsc-target-mini-detail.svg',
  './src/targets/ipsc-target-mini-result.svg',
  './src/workers/ballistics-worker.js',
  './src/workers/worker-pool.js',
  './src/vendor/js-quantities/quantities.mjs',
  './src/vendor/fflate/fflate.js',
  './src/vendor/i18next/i18next.js',
  './src/vendor/jspdf/jspdf.umd.min.js',
  './src/vendor/svg2pdf/svg2pdf.umd.min.js',
  './src/vendor/pdf-fonts/faces.js',
  './src/vendor/pdf-fonts/Overpass-Regular.ttf',
  './src/vendor/pdf-fonts/Overpass-Bold.ttf',
  './src/pdf/font-style.js',
  './src/pdf/page-size.js',
  './src/pdf/text-replace.js',
  './src/pdf/font-registry.js',
  './src/pdf/template-dom.js',
  './src/pdf/template-pdf.js',
  './src/printable-card/rows.js',
  './src/printable-card/card-data.js',
  './src/printable-card/card-values.js',
  './src/printable-card/card-pdf.js',
  './src/printable-card/table-svg.js',
  './src/printable-card/photo-svg.js',
  './src/printable-card/svg-text.js',
  './src/printable-card/printable-card-a4-pdf-template.svg',
  './src/printable-card/printable-card-letter-pdf-template.svg',
  './src/printable-card/printable-card-a5-table-pdf-template.svg',
  './src/printable-card/printable-card-a5-media-pdf-template.svg',
  './src/printable-card/printable-card-half-letter-table-pdf-template.svg',
  './src/printable-card/printable-card-half-letter-media-pdf-template.svg',
  // online weather services: settings, UI, engine and station-source adapters
  './src/online-weather-prefs.js',
  './src/device-position-state.js',
  './src/shot-position.js',
  './src/ui/position-inputs.js',
  './src/ui/earth-position-block.js',
  './src/magnetic-declination.js',
  './src/weather-hints-prefs.js',
  './src/ui/weather/online-weather-settings.js',
  './src/ui/weather/station-details.js',
  './src/ui/weather/weather-block.js',
  './src/ui/weather/weather-hints.js',
  './src/ui/weather/weather-text.js',
  './src/ui/locations/coordinates-text.js',
  './src/weather/activation.js',
  './src/weather/atmosphere.js',
  './src/weather/availability.js',
  './src/weather/cache.js',
  './src/weather/combine.js',
  './src/weather/coordinates.js',
  './src/weather/diurnal.js',
  './src/weather/geo.js',
  './src/weather/hints-eval.js',
  './src/weather/hints.js',
  './src/weather/geoid-sh.js',
  './src/weather/countries.js',
  './src/weather/geoid.js',
  './src/weather/location.js',
  './src/weather/metar.js',
  './src/weather/net.js',
  './src/weather/pipeline.js',
  './src/weather/qc.js',
  './src/weather/reduce.js',
  './src/weather/refresh-gate.js',
  './src/weather/runtime.js',
  './src/weather/select.js',
  './src/weather/service.js',
  './src/weather/sources/brightsky.js',
  './src/weather/sources/common.js',
  './src/weather/sources/dmi.js',
  './src/weather/sources/eccc.js',
  './src/weather/sources/geosphere.js',
  './src/weather/sources/iem-synop.js',
  './src/weather/sources/iem-us.js',
  './src/weather/sources/iem.js',
  './src/weather/sources/index.js',
  './src/weather/sources/meteoswiss.js',
  './src/weather/sources/types.js',
  './src/locales/en.json',
  './src/locales/fr.json',
  './src/locales/ru.json',
  './src/locales/de.json',
  './src/locales/it.json',
  './src/bullets/caliber-designations.json' // one shared lookup file, not one-per-bullet — fine to list by hand
];

// One entry per bullet library (each library ships one consolidated
// bullets.json, not one file per bullet — see bullets.js's loadBullet())
// and one per rifle, scope and reticle, derived from the imported catalogs rather than
// enumerated here — this is the whole point of the module-worker switch,
// and is what keeps this file's size independent of how large either
// library grows.
const BULLET_URLS = BULLET_LIBRARIES.map((lib) => `./src/bullets/${lib.id}/bullets.json`);
const RIFLE_URLS = RIFLE_IDS.map((id) => `./src/rifles/${id}.json`);
const SCOPE_URLS = SCOPE_IDS.map((id) => `./src/scopes/${id}.json`);
const RETICLE_URLS = RETICLE_IDS.map((id) => `./src/reticles/${id}.json`);

const PRECACHE_URLS = [...APP_SHELL_URLS, ...BULLET_URLS, ...RIFLE_URLS, ...SCOPE_URLS, ...RETICLE_URLS];

// A transient failure (dropped connection, a momentary 502/503) gets a
// few retries with a short backoff before it's accepted as a real loss —
// most of what would otherwise permanently blank out one precached file
// is just a passing blip. `!response.ok` is treated as a failure here
// too, not just a thrown network error, so a transient error response
// doesn't get cached as if it were the real file.
function precacheOne(cache, url, attemptsLeft) {
  return fetch(url, { cache: 'reload' })
    .then((response) => {
      if (!response.ok) throw new Error(`${response.status} fetching ${url}`);
      return cache.put(url, response);
    })
    .catch((err) => {
      if (attemptsLeft <= 1) throw err;
      return new Promise((resolve) => setTimeout(resolve, 750))
        .then(() => precacheOne(cache, url, attemptsLeft - 1));
    });
}

self.addEventListener('install', (event) => {
  const startedAt = Date.now();
  console.log(`[sw ${CACHE_VERSION}] install starting: ${PRECACHE_URLS.length} files to precache`);
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => Promise.all(
        // cache.addAll() fetches with default HTTP-cache semantics, so a
        // file the browser's own HTTP cache still has warm from an earlier
        // version gets precached again unchanged — a new CACHE_VERSION
        // silently inherits stale bytes for whichever files happened to
        // still be warm. { cache: 'reload' } forces every precache fetch
        // to hit the network, so a version bump always reflects what's
        // actually on disk.
        //
        // Each fetch catches its own failure (after retries, see
        // precacheOne above) rather than letting it propagate: this list
        // runs to ~360 concurrent requests, and Promise.all fails the
        // *entire* install the moment any single one rejects — with
        // nothing cached at all, silently, since app.js's register()
        // swallows the rejection. Losing one file to a failure retries
        // couldn't fix is far better than losing every file; whatever's
        // still missed here gets opportunistically cached by the fetch
        // handler below on the next successful online visit to it.
        PRECACHE_URLS.map((url) => precacheOne(cache, url, 3).then(
          () => ({ url, ok: true }),
          (err) => ({ url, ok: false, error: String(err && err.message || err) })
        ))
      ))
      .then((results) => {
        const failed = results.filter((r) => !r.ok);
        const elapsedMs = Date.now() - startedAt;
        if (failed.length === 0) {
          console.log(`[sw ${CACHE_VERSION}] install complete: all ${results.length} files cached (${elapsedMs}ms)`);
        } else {
          console.warn(
            `[sw ${CACHE_VERSION}] install complete with ${failed.length}/${results.length} files still missing after retries (${elapsedMs}ms):`,
            failed.map((f) => `${f.url} — ${f.error}`)
          );
        }
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => {
        const stale = keys.filter((k) => k !== CACHE_NAME);
        return Promise.all(stale.map((k) => caches.delete(k))).then(() => stale);
      })
      .then((stale) => {
        console.log(`[sw ${CACHE_VERSION}] activated${stale.length ? `, dropped stale cache(s): ${stale.join(', ')}` : ''}`);
        return self.clients.claim();
      })
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    // { cache: 'reload' } for the same reason precacheOne() above uses it:
    // a plain fetch(event.request) still obeys ordinary HTTP caching, so a
    // host that sends a cacheable Cache-Control/Expires header on these
    // files lets the browser's own HTTP cache silently satisfy this "goes
    // to network" call from disk — no request ever reaches the server,
    // and every version bump stays invisible until something else (a
    // manual "clear browsing data") empties that HTTP cache. This is
    // "network-first" in fact, not just in the service worker's own belief
    // about what it just did.
    fetch(event.request, { cache: 'reload' }).then((response) => {
      if (response.ok) {
        const copy = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(event.request, copy));
      }
      return response;
    }).catch(() =>
      // ignoreSearch: caches.match() is an exact-URL match by default,
      // including the query string — but Android's Chrome sometimes
      // appends its own launch param (e.g. ?homescreen=1) when relaunching
      // an installed PWA, which this app never precaches with any query
      // string attached. An exact-match miss there resolves to undefined,
      // and respondWith(undefined) is what makes Chrome show its own
      // native offline page instead of anything from this app — confirmed
      // by reproducing exactly that with a foreign query string appended
      // to an otherwise-precached, fully offline-cached URL.
      caches.match(event.request, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        // Still nothing (an address never precached at all, not just a
        // stray query string) — for an actual page load, falling back to
        // the app shell beats an unresolved response turning into that
        // same native offline page; the hash router sorts out the right
        // view client-side once it runs. Non-navigation requests (a
        // missing image, a bullet id that was never cached) still resolve
        // to undefined here, which is the correct "just don't have it"
        // outcome for those.
        if (event.request.mode === 'navigate') {
          console.warn(`[sw ${CACHE_VERSION}] offline navigation to ${url.pathname}${url.search} had no cache match — falling back to the app shell`);
          return caches.match('./index.html');
        }
        console.error(`[sw ${CACHE_VERSION}] offline fetch failed with no cache match at all: ${url.pathname}${url.search}`);
      })
    )
  );
});
