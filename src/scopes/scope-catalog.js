// The scopes bundled with the app — a plain id list, kept as a real ES
// module for the same reason as rifles/rifle-catalog.js: the app
// (scopes.js) and the module-type service worker both import it, one
// source of truth for both. Each id has its record, in the stored form
// (scope-record.js), at ./<id>.json; every reticle a built-in scope lists
// is a built-in one (reticles/reticle-catalog.js).
export const SCOPE_IDS = [
  'sb-pm2-3-20x50',
  'sb-cm2-6-36x56',
  'sb-pm2-3-20x50-ultra-short',
  'sb-pm2-5-20x50-ultra-short',
  'sb-pm2-5-25x56',
  'sb-pm2-5-45x56-high-power',
  'sb-pm2-3-27x56-high-power',
  'trijicon-acog-4x32-rco-m4',
  'element-immersive-5x30-mrad',
  'element-immersive-5x30-bdc',
  'nightforce-atacr-4-16x42-f1',
  'nightforce-atacr-4-20x50-f1',
  'nightforce-atacr-5-25x56-f1',
  'nightforce-atacr-7-35x56-f1',
  'nightforce-nx8-2-5-20x50-f1',
  'nightforce-nx8-4-32x50-f1',
  'nightforce-nx6-3-18x50-f1',
  'nightforce-nx6-5-30x56-f1',
  'nightforce-nx6-6-36x56-f1',
  'nightforce-shv-4-14x50-f1',
  'generic-3-12x-ffp-mrad',
  'generic-4-16x-ffp-mrad',
  'generic-4-24x-ffp-mrad',
  'generic-5-25x-ffp-mrad',
  'generic-5-30x-ffp-mrad'
];
