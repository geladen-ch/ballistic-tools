import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom } from './helpers/fake-dom.js';

installFakeDom();

const scopes = await import('../src/scopes.js');
const reticles = await import('../src/reticles.js');
const { validateScopeRecord, actualMagnificationMin, DEFAULT_CLICK_RAD } = await import('../src/scope-record.js');
const { validateReferenceScope } = await import('../src/reticle/scope.js');
const { fieldOfViewWidth, converter, mradToRad, radToMrad } = await import('../src/quantity.js');

const close = (a, b, eps) => assert.ok(Math.abs(a - b) <= eps, `${a} !== ${b}`);

const GENERIC_SCOPES = ['generic-3-12x-ffp-mrad', 'generic-4-16x-ffp-mrad', 'generic-4-24x-ffp-mrad', 'generic-5-25x-ffp-mrad', 'generic-5-30x-ffp-mrad'];
const GENERIC_RETICLES = ['generic-mildot', 'generic-milhash', 'generic-tree-mrad'];
const MSR2_RETICLES = ['finnaccuracy-msr2-sb', 'finnaccuracy-msr2-sb5', 'finnaccuracy-msr2-sb-high-power'];
const FINNACCURACY_RETICLES = [...MSR2_RETICLES, 'finnaccuracy-msr'];
const HORUS_RETICLES = ['horus-tremor-3', 'horus-tremor-5'];
const MSR2_SCOPES = ['sb-pm2-3-20x50-ultra-short', 'sb-pm2-5-20x50-ultra-short', 'sb-pm2-5-25x56', 'sb-pm2-5-45x56-high-power', 'sb-pm2-3-27x56-high-power'];
const ELEMENT_SCOPES = ['element-immersive-5x30-mrad', 'element-immersive-5x30-bdc'];
const ELEMENT_RETICLES = ['element-lpr-1d-mrad', 'element-lpr-1d-bdc'];
// The Nightforce F1 scopes offered with the MIL-XT, as the reticle sheet
// lists them (the SHV from its earlier edition): model, zoom range, the
// reticle's line thickness in that scope (mil), the field of view at
// 100 yd at both ends (ft), and the other built-in reticles Nightforce offers in it.
const NIGHTFORCE_SPEC = [
  ['ATACR 4-16x42 F1', 4, 16, 0.040, 26.9, 6.9, ['nightforce-mil-r-atacr-4-16x42', 'horus-tremor-3']],
  ['ATACR 4-20x50 F1', 4, 20, 0.040, 23.6, 6.1, ['horus-tremor-3']],
  ['ATACR 5-25x56 F1', 5, 25, 0.030, 18.7, 4.9, ['horus-tremor-3']],
  ['ATACR 7-35x56 F1', 7, 35, 0.033, 15.0, 3.4, ['horus-tremor-3', 'horus-tremor-5']],
  ['NX8 2.5-20x50 F1', 2.5, 20, 0.041, 41.8, 7.0, ['horus-tremor-3']],
  ['NX8 4-32x50 F1', 4, 32, 0.036, 26.1, 4.6, ['horus-tremor-3', 'horus-tremor-5']],
  ['NX6 3-18x50 F1', 3, 18, 0.042, 35.3, 7.3, []],
  ['NX6 5-30x56 F1', 5, 30, 0.036, 24.2, 4.0, []],
  ['NX6 6-36x56 F1', 6, 36, 0.034, 19.4, 3.2, []],
  ['SHV 4-14x50 F1', 4, 14, 0.043, 25.1, 7.4, ['nightforce-mil-r-shv']]
];
const nightforceSlug = (model) => model.replace(/ F1$/, '').toLowerCase().replace(/[ .]/g, '-');
const NIGHTFORCE_SCOPES = NIGHTFORCE_SPEC.map(([model]) => `nightforce-${nightforceSlug(model)}-f1`);
const MIL_XT_RETICLES = NIGHTFORCE_SPEC.map(([model]) => `nightforce-mil-xt-${nightforceSlug(model)}`);
const CONTRIBUTED_RETICLES = [
  'hensoldt-mil-hash', 'leupold-pr2-mil', 'nightforce-mil-r-shv', 'nightforce-mil-r-atacr-4-16x42', ...MIL_XT_RETICLES, 'premier-reticles-gen-2-xr', 'sig-sauer-dev-l-mrad', 'sig-sauer-mrad-milling-2-0',
  'steiner-scr', 'steiner-scr-t5xi-3-15x50', 'steiner-scr2-mil', 'tangent-theta-gen-2-mil-dot', 'tangent-theta-gen-3-xr', 'zeiss-zf-mri',
  'zeiss-zf-mri-lrp-s5-318-50'
];
// The scopes that ship the other contributed reticles: id, name, zoom range,
// the field of view at both ends as given (m at 100 m or ft at 100 yd), and
// the built-in reticles offered in them.
const CONTRIBUTED_SCOPE_SPEC = [
  ['leupold-mark-5hd-3-6-18x44', 'Leupold Mark 5HD 3.6-18x44 M5C3 FFP', 3.6, 18, 28.3, 5.8, 'ft', ['leupold-pr2-mil', 'horus-tremor-3']],
  ['leupold-mark-5hd-5-25x56', 'Leupold Mark 5HD 5-25x56 M5C3 FFP', 5, 25, 20.4, 4.2, 'ft', ['leupold-pr2-mil', 'horus-tremor-3']],
  ['leupold-mark-5hd-7-35x56', 'Leupold Mark 5HD 7-35x56 M5C3 FFP', 7, 35, 14.7, 3.0, 'ft', ['leupold-pr2-mil', 'horus-tremor-3']],
  ['leupold-mark-4hd-4-5-18x52', 'Leupold Mark 4HD 4.5-18x52 M5C3 Side Focus FFP', 4.5, 18, 23.1, 5.2, 'ft', ['leupold-pr2-mil']],
  ['leupold-mark-4hd-6-24x52', 'Leupold Mark 4HD 6-24x52 M5C3 Side Focus FFP', 6, 24, 17.3, 4.7, 'ft', ['leupold-pr2-mil']],
  ['leupold-mark-4hd-8-32x56', 'Leupold Mark 4HD 8-32x56 M5C3 Side Focus FFP', 8, 32, 13.1, 3.4, 'ft', ['leupold-pr2-mil']],
  ['sig-sauer-tango4-6-24x50', 'Sig Sauer Tango4 6-24x50 FFP', 6, 24, 16.8, 4.2, 'ft', ['sig-sauer-dev-l-mrad']],
  ['sig-sauer-tango6-3-18x44', 'Sig Sauer Tango6 3-18x44 FFP', 3, 18, 32, 5.8, 'ft', ['sig-sauer-dev-l-mrad']],
  ['sig-sauer-tango6-5-30x56', 'Sig Sauer Tango6 5-30x56 FFP', 5, 30, 18.9, 3.3, 'ft', ['sig-sauer-dev-l-mrad']],
  ['sig-sauer-tango-dmr-3-18x44', 'Sig Sauer Tango-DMR 3-18x44 FFP', 3, 18, 34.9, 5.8, 'ft', ['sig-sauer-mrad-milling-2-0']],
  ['sig-sauer-tango-msr-3-18x50', 'Sig Sauer Tango-MSR 3-18x50 FFP', 3, 18, 34.9, 5.8, 'ft', ['sig-sauer-mrad-milling-2-0']],
  ['sig-sauer-tango-msr-5-30x56', 'Sig Sauer Tango-MSR 5-30x56 FFP', 5, 30, 21.0, 3.5, 'ft', ['sig-sauer-mrad-milling-2-0']],
  ['steiner-t5xi-3-15x50', 'Steiner T5Xi 3-15x50', 3, 15, 36, 7.3, 'ft', ['steiner-scr-t5xi-3-15x50']],
  ['steiner-t5xi-5-25x56', 'Steiner T5Xi 5-25x56', 5, 25, 21.5, 4.3, 'ft', ['steiner-scr']],
  ['steiner-t6xi-2-5-15x50', 'Steiner T6Xi 2.5-15x50', 2.5, 15, 44.5, 8.5, 'ft', ['steiner-scr-t5xi-3-15x50']],
  ['steiner-t6xi-3-18x56', 'Steiner T6Xi 3-18x56', 3, 18, 37, 7, 'ft', ['steiner-scr2-mil']],
  ['steiner-t6xi-5-30x56', 'Steiner T6Xi 5-30x56', 5, 30, 22, 4, 'ft', ['steiner-scr2-mil']],
  ['tangent-theta-tt315m', 'Tangent Theta TT315M 3-15x50 Marksman', 3, 15, 12.8, 2.8, 'm', ['tangent-theta-gen-2-mil-dot', 'premier-reticles-gen-2-xr', 'tangent-theta-gen-3-xr']],
  ['tangent-theta-tt315p', 'Tangent Theta TT315P 3-15x50 Professional', 3, 15, 12.8, 2.8, 'm', ['tangent-theta-gen-2-mil-dot', 'tangent-theta-gen-3-xr', 'horus-tremor-3']],
  ['tangent-theta-tt525p', 'Tangent Theta TT525P 5-25x56 Professional', 5, 25, 7.6, 1.6, 'm', ['premier-reticles-gen-2-xr', 'tangent-theta-gen-3-xr', 'horus-tremor-3']],
  ['tangent-theta-tt735p', 'Tangent Theta TT735P 7-35x56 Professional', 7, 35, 5.41, 1.08, 'm', ['horus-tremor-3']],
  ['zeiss-lrp-s5-318-50', 'Zeiss LRP S5 318-50', 3.6, 18, 10.0, 2.0, 'm', ['zeiss-zf-mri-lrp-s5-318-50']],
  ['zeiss-lrp-s5-525-56', 'Zeiss LRP S5 525-56', 5, 25, 7.5, 1.5, 'm', ['zeiss-zf-mri']],
  ['zeiss-lrp-s3-425-50', 'Zeiss LRP S3 425-50', 4, 25, 9.5, 1.6, 'm', ['zeiss-zf-mri']],
  ['zeiss-lrp-s3-636-56', 'Zeiss LRP S3 636-56', 6, 36, 6.8, 1.1, 'm', ['zeiss-zf-mri']]
];
const CONTRIBUTED_SCOPES = CONTRIBUTED_SCOPE_SPEC.map(([id]) => id);

test('the built-in catalogs are plain id lists', () => {
  assert.deepEqual(scopes.loadScopeCatalog(), ['sb-pm2-3-20x50', 'sb-cm2-6-36x56', ...MSR2_SCOPES, 'trijicon-acog-4x32-rco-m4', ...ELEMENT_SCOPES, ...NIGHTFORCE_SCOPES, ...CONTRIBUTED_SCOPES, ...GENERIC_SCOPES]);
  assert.deepEqual(reticles.loadReticleCatalog(), ['sb-p4fl', 'sb-p5fl', 'sb-tr2id', 'sb-gr2id', 'sb-m1fl', ...FINNACCURACY_RETICLES, ...HORUS_RETICLES, 'trijicon-rco-m4-chevron', ...ELEMENT_RETICLES, ...CONTRIBUTED_RETICLES, ...GENERIC_RETICLES]);
  assert.ok(scopes.isBuiltInScopeId('sb-pm2-3-20x50') && !scopes.isBuiltInScopeId('user-scope-x'));
  assert.ok(reticles.isBuiltInReticleId('sb-p4fl') && !reticles.isBuiltInReticleId('user-reticle-x'));
});

test('every built-in scope is valid and lists only built-in reticles that load', async () => {
  const all = await scopes.loadBuiltInScopes();
  assert.equal(all.length, 50);
  for (const scope of all) {
    assert.deepEqual(validateScopeRecord(scope), {}, scope.id);
    assert.ok(scope.reticleIds.length > 0, scope.id);
    for (const id of scope.reticleIds) {
      assert.ok(reticles.isBuiltInReticleId(id), `${scope.id} -> ${id}`);
      await reticles.loadReticle(id);
    }
  }
});

test('the built-in scopes, as specified', async () => {
  const pm2 = await scopes.loadScope('sb-pm2-3-20x50');
  assert.equal(pm2.name, 'Schmidt & Bender 3-20x50 PM II');
  assert.deepEqual([pm2.type, pm2.magnificationMin, pm2.magnificationMax, pm2.clickUnit], ['ffp', 3, 20, 'mrad']);
  close(pm2.clickHorizontalRad, DEFAULT_CLICK_RAD.mrad, 1e-15);
  close(actualMagnificationMin(pm2), 3.23, 0.005);
  assert.deepEqual(pm2.reticleIds, ['sb-p4fl', 'sb-gr2id', 'finnaccuracy-msr']);

  const cm2 = await scopes.loadScope('sb-cm2-6-36x56');
  assert.deepEqual([cm2.model, cm2.magnificationMin, cm2.magnificationMax, cm2.reticleIds[0]], ['6-36x56 CM II', 6, 36, 'sb-tr2id']);
  assert.deepEqual(cm2.reticleIds, ['sb-tr2id', 'sb-m1fl', 'sb-p5fl']);
  close(actualMagnificationMin(cm2), 6.16, 0.005);

  const acog = await scopes.loadScope('trijicon-acog-4x32-rco-m4');
  assert.deepEqual([acog.manufacturer, acog.type, acog.magnificationMin, acog.magnificationMax, acog.clickUnit], ['Trijicon', 'fixed', 4, 4, 'arcmin']);
  close(acog.clickVerticalRad, DEFAULT_CLICK_RAD.arcmin, 1e-15);
  assert.deepEqual(acog.reticleIds, ['trijicon-rco-m4-chevron']);
});

test('the S&B PM II scopes with the MSR2 reticles: FFP, 0.1 mrad, field of view and zoom as specified, an MSR2 variant, the P4FL and, where S&B offer it, the GR²ID', async () => {
  const spec = [
    ['3-20x50 PM II Ultra Short', 3, 20, 13, 2.1, ['finnaccuracy-msr2-sb', 'sb-p4fl', 'horus-tremor-3']],
    ['5-20x50 PM II Ultra Short', 5, 20, 7.8, 2.0, ['finnaccuracy-msr2-sb', 'sb-p4fl', 'finnaccuracy-msr', 'horus-tremor-3', 'horus-tremor-5']],
    ['5-25x56 PM II', 5, 25, 5.3, 1.5, ['finnaccuracy-msr2-sb5', 'sb-p4fl', 'sb-gr2id', 'finnaccuracy-msr', 'horus-tremor-3', 'sb-p5fl']],
    ['5-45x56 PM II High Power', 5, 45, 7.8, 0.9, ['finnaccuracy-msr2-sb5', 'sb-p4fl', 'sb-gr2id', 'horus-tremor-3']],
    ['3-27x56 PM II High Power', 3, 27, 13, 1.4, ['finnaccuracy-msr2-sb-high-power', 'sb-p4fl', 'sb-gr2id', 'horus-tremor-3']]
  ];
  for (const [i, [model, min, max, fovMaxM, fovMinM, reticleIds]] of spec.entries()) {
    const scope = await scopes.loadScope(MSR2_SCOPES[i]);
    assert.equal(scope.name, `Schmidt & Bender ${model}`);
    assert.deepEqual([scope.type, scope.magnificationMin, scope.magnificationMax, scope.clickUnit], ['ffp', min, max, 'mrad']);
    close(scope.clickHorizontalRad, DEFAULT_CLICK_RAD.mrad, 1e-15);
    close(scope.clickVerticalRad, DEFAULT_CLICK_RAD.mrad, 1e-15);
    close(fieldOfViewWidth(scope.fovMaxRad, scope.fovDistanceM), fovMaxM, 1e-9);
    close(fieldOfViewWidth(scope.fovMinRad, scope.fovDistanceM), fovMinM, 1e-9);
    assert.deepEqual(scope.reticleIds, reticleIds);
  }
  for (const id of FINNACCURACY_RETICLES) {
    const reticle = await reticles.loadReticle(id);
    assert.equal(reticle.manufacturer, 'FinnAccuracy', id);
    assert.deepEqual([reticle.illumination.enabled, reticle.illumination.colour], [true, 'red'], id);
  }
});

test('the Nightforce F1 scopes: FFP, 0.1 mrad, zoom and field of view as specified, each with its own MIL-XT version and the Horus reticles offered in it', async () => {
  const mToFt = converter('m', 'ft');
  const ydToM = converter('yd', 'm');
  const widthFt = (rad) => mToFt(fieldOfViewWidth(rad, ydToM(100)));
  for (const [i, [model, min, max, , fovMaxFt, fovMinFt, horus]] of NIGHTFORCE_SPEC.entries()) {
    const scope = await scopes.loadScope(NIGHTFORCE_SCOPES[i]);
    assert.equal(scope.name, `Nightforce ${model}`);
    assert.deepEqual([scope.type, scope.magnificationMin, scope.magnificationMax, scope.clickUnit], ['ffp', min, max, 'mrad']);
    close(scope.clickHorizontalRad, DEFAULT_CLICK_RAD.mrad, 1e-15);
    close(scope.clickVerticalRad, DEFAULT_CLICK_RAD.mrad, 1e-15);
    close(widthFt(scope.fovMaxRad), fovMaxFt, 1e-9);
    assert.equal(scope.fovDistanceM, 100);
    close(widthFt(scope.fovMinRad), fovMinFt, 1e-9);
    assert.deepEqual(scope.reticleIds, [MIL_XT_RETICLES[i], ...horus]);
  }
});

test('the MIL-XT versions: one drawing, each with its scope\'s line thickness and zoom range', async () => {
  const geometry = (r) => r.elements.map(({ id, width, shape, ...rest }) => ({ ...rest, paths: shape?.paths.map(({ stroke, ...p }) => p) }));
  const base = await reticles.loadReticle('nightforce-mil-xt-atacr-5-25x56');
  for (const [i, [model, min, max, lineMil]] of NIGHTFORCE_SPEC.entries()) {
    const reticle = await reticles.loadReticle(MIL_XT_RETICLES[i]);
    assert.equal(reticle.name, `Nightforce MIL-XT (${model})`);
    assert.equal(reticle.source, 'Contributed by Chris S.');
    assert.deepEqual([reticle.illumination.enabled, reticle.illumination.colour], [true, 'red']);
    assert.deepEqual(reticle.referenceScope, { type: 'ffp', zoomMin: min, zoomMax: max, calibrationZoom: max });
    const lines = reticle.elements.filter((e) => e.type === 'hline' || e.type === 'vline');
    assert.ok(lines.length > 0 && lines.every((e) => Math.abs(e.width - mradToRad(lineMil)) < 1e-12), reticle.id);
    const tip = reticle.elements.find((e) => e.type === 'svg');
    close(tip.shape.paths[0].stroke * tip.scale, mradToRad(lineMil), 1e-12);
    assert.deepEqual(geometry(reticle), geometry(base), reticle.id);
  }
});

test('the scopes of the other contributed reticles: FFP, 0.1 mrad, zoom and field of view as specified, with the built-in reticles offered in them', async () => {
  const mToFt = converter('m', 'ft');
  const ydToM = converter('yd', 'm');
  const width = (rad, unit) => (unit === 'm' ? fieldOfViewWidth(rad, 100) : mToFt(fieldOfViewWidth(rad, ydToM(100))));
  for (const [id, name, min, max, fovMax, fovMin, unit, reticleIds] of CONTRIBUTED_SCOPE_SPEC) {
    const scope = await scopes.loadScope(id);
    assert.equal(scope.name, name);
    assert.deepEqual([scope.type, scope.magnificationMin, scope.magnificationMax, scope.clickUnit, scope.fovDistanceM], ['ffp', min, max, 'mrad', 100], id);
    close(scope.clickHorizontalRad, DEFAULT_CLICK_RAD.mrad, 1e-15);
    close(scope.clickVerticalRad, DEFAULT_CLICK_RAD.mrad, 1e-15);
    close(width(scope.fovMaxRad, unit), fovMax, 1e-9);
    close(width(scope.fovMinRad, unit), fovMin, 1e-9);
    assert.deepEqual(scope.reticleIds, reticleIds, id);
  }
});

test('the per-scope versions of contributed reticles: the base drawing with the line weights the manufacturer gives for those scopes', async () => {
  const lines = (r) => r.elements.filter((e) => e.type === 'hline' || e.type === 'vline');
  const strip = (r) => r.elements.map(({ id, width, diameter, y, endY, ...rest }) => rest);
  const widthsMil = (r) => [...new Set(lines(r).map((e) => Math.round(radToMrad(e.width) * 1e4) / 1e4))].sort();

  const pr2 = await reticles.loadReticle('leupold-pr2-mil');
  assert.deepEqual(widthsMil(pr2), [0.03]);

  const zeiss = await reticles.loadReticle('zeiss-zf-mri');
  const zeiss318 = await reticles.loadReticle('zeiss-zf-mri-lrp-s5-318-50');
  assert.deepEqual(zeiss318.referenceScope, { type: 'ffp', zoomMin: 3.6, zoomMax: 18, calibrationZoom: 18 });
  assert.deepEqual(widthsMil(zeiss).filter((w) => w < 0.1), [0.03]);
  assert.deepEqual(widthsMil(zeiss318).filter((w) => w < 0.1), [0.04]);
  assert.ok(zeiss.elements.filter((e) => e.type === 'dot').every((e) => Math.abs(radToMrad(e.diameter) - 0.04) < 1e-9));
  assert.ok(zeiss318.elements.filter((e) => e.type === 'dot').every((e) => Math.abs(radToMrad(e.diameter) - 0.05) < 1e-9));
  assert.deepEqual(strip(zeiss318), strip(zeiss));

  const scr = await reticles.loadReticle('steiner-scr');
  const scr315 = await reticles.loadReticle('steiner-scr-t5xi-3-15x50');
  assert.deepEqual(scr315.referenceScope, { type: 'ffp', zoomMin: 3, zoomMax: 15, calibrationZoom: 15 });
  assert.deepEqual(widthsMil(scr), [0.02, 0.03, 0.035]);
  assert.deepEqual(widthsMil(scr315), [0.04, 0.05]);
  const shortTick = (e) => e.type === 'vline' && (e.y === 0 || e.endY === 0) ? Math.round(radToMrad(Math.abs(e.y + e.endY)) * 1e4) / 1e4 : null;
  assert.equal(scr.elements.filter((e) => shortTick(e) === 0.1 && Math.abs(radToMrad(e.width) - 0.035) < 1e-9).length, 12);
  assert.equal(scr315.elements.filter((e) => shortTick(e) === 0.13).length, 12);
  assert.deepEqual(strip(scr315), strip(scr));
});

test('the MIL-R versions: the 15 Mil-Radian F1 drawing, with each scope\'s line weight, post tip and illumination', async () => {
  const shv = await reticles.loadReticle('nightforce-mil-r-shv');
  const atacr = await reticles.loadReticle('nightforce-mil-r-atacr-4-16x42');
  assert.deepEqual([shv.name, atacr.name], ['Nightforce MIL-R (SHV 4-14x50 F1)', 'Nightforce MIL-R (ATACR 4-16x42 F1)']);
  const mil = (rad) => Math.round(radToMrad(rad) * 1e4) / 1e4;
  const lines = (r) => r.elements.filter((e) => e.type === 'hline' || e.type === 'vline');
  const widths = (r) => [...new Set(lines(r).map((e) => mil(e.width)))].sort((a, b) => a - b);
  assert.deepEqual(widths(shv), [0.029, 0.04, 0.47]);
  assert.deepEqual(widths(atacr), [0.029, 0.05, 0.47]);
  for (const r of [shv, atacr]) {
    assert.deepEqual(r.elements.filter((e) => e.type === 'bdc').map((e) => mil(e.y)), Array.from({ length: 16 }, (_, k) => k), r.id);
    // the wide bar closing the elevation scale at 15 mil, the 0.1-mil ladder above it
    assert.ok(lines(r).some((e) => e.type === 'hline' && mil(e.y) === 15 && mil(e.x) === -1 && mil(e.endX) === 1), r.id);
    assert.equal(r.elements.filter((e) => e.type === 'svg').length, 2, r.id);
  }
  // SHV: centre-only illumination; ATACR F1: every main line, none of the numbers, the ranging T or the posts
  assert.deepEqual(shv.elements.filter((e) => e.illuminated).map((e) => e.type), ['hline', 'vline']);
  const atacrLit = atacr.elements.filter((e) => e.illuminated);
  assert.ok(atacrLit.length > 20 && atacrLit.every((e) => (e.type === 'hline' || e.type === 'vline') && mil(e.width) === 0.05));
  assert.ok(atacr.elements.filter((e) => e.type === 'number' || e.type === 'svg').every((e) => !e.illuminated));
  const tip = (r) => r.elements.find((e) => e.type === 'svg' && e.name === 'post-horizontal').shape.paths[0].d;
  assert.notEqual(tip(shv), tip(atacr));
});

test('the Element Optics Immersive 5x30 scopes: fixed 5x, 10.2 m at 100 m, the MRAD variant in 0.1 mrad clicks and the BDC one in 1/4 MOA, each with its LPR-1D reticle', async () => {
  for (const [i, [variant, clickUnit, click]] of [['MRAD', 'mrad', DEFAULT_CLICK_RAD.mrad], ['BDC', 'arcmin', DEFAULT_CLICK_RAD.arcmin]].entries()) {
    const scope = await scopes.loadScope(ELEMENT_SCOPES[i]);
    assert.equal(scope.name, `Element Optics Immersive 5x30 ${variant}`);
    assert.deepEqual([scope.type, scope.magnificationMin, scope.magnificationMax, scope.clickUnit], ['fixed', 5, 5, clickUnit]);
    close(scope.clickHorizontalRad, click, 1e-15);
    close(scope.clickVerticalRad, click, 1e-15);
    close(fieldOfViewWidth(scope.fovMaxRad, scope.fovDistanceM), 10.2, 1e-9);
    assert.deepEqual(scope.reticleIds, [ELEMENT_RETICLES[i]]);
    const reticle = await reticles.loadReticle(ELEMENT_RETICLES[i]);
    assert.equal(reticle.name, `Element Optics LPR-1D ${variant}`);
    assert.ok(reticle.elements.some((e) => e.type === 'svg'), reticle.id);
  }
});

test('the generic scopes: FFP, 0.1 mrad, every generic reticle, the field of view from 12 m at 100 m at 3x', async () => {
  for (const [id, min, max] of [[0, 3, 12], [1, 4, 16], [2, 4, 24], [3, 5, 25], [4, 5, 30]]) {
    const scope = await scopes.loadScope(GENERIC_SCOPES[id]);
    assert.equal(scope.name, `Generic ${min}-${max}x FFP (mrad)`);
    assert.deepEqual([scope.manufacturer, scope.type, scope.magnificationMin, scope.magnificationMax, scope.clickUnit], ['Generic', 'ffp', min, max, 'mrad']);
    close(scope.clickHorizontalRad, DEFAULT_CLICK_RAD.mrad, 1e-15);
    close(scope.clickVerticalRad, DEFAULT_CLICK_RAD.mrad, 1e-15);
    assert.deepEqual(scope.reticleIds, GENERIC_RETICLES);
    close(fieldOfViewWidth(scope.fovMaxRad, scope.fovDistanceM) * min, 36, 1e-9);
    close(fieldOfViewWidth(scope.fovMinRad, 100) * max, 36, 1e-9);
    close(actualMagnificationMin(scope), min, 1e-9);
  }
});

test('the built-in reticles decode, with their reference scopes', async () => {
  const all = await reticles.loadBuiltInReticles();
  assert.deepEqual(all.map((r) => r.name), ['Schmidt & Bender P4FL', 'Schmidt & Bender P5FL', 'Schmidt & Bender TR²ID', 'Schmidt & Bender GR²ID', 'Schmidt & Bender M1FL', 'FinnAccuracy MSR2 SB', 'FinnAccuracy MSR2 SB5', 'FinnAccuracy MSR2 SB High Power', 'FinnAccuracy MSR', 'Horus Tremor 3', 'Horus Tremor 5', 'Trijicon RCO M4/M150 Chevron', 'Element Optics LPR-1D MRAD', 'Element Optics LPR-1D BDC', 'Hensoldt Mil Hash', 'Leupold PR2 MIL', 'Nightforce MIL-R (SHV 4-14x50 F1)', 'Nightforce MIL-R (ATACR 4-16x42 F1)', ...NIGHTFORCE_SPEC.map(([model]) => `Nightforce MIL-XT (${model})`), 'Premier Reticles Gen 2 XR', 'Sig Sauer Dev L MRAD', 'Sig Sauer MRAD Milling 2.0', 'Steiner SCR (T5Xi 5-25x56)', 'Steiner SCR (T5Xi 3-15x50, T6Xi 2.5-15x50)', 'Steiner SCR2 MIL', 'Tangent Theta Gen 2 Mil Dot', 'Tangent Theta Gen 3 XR', 'Zeiss ZF-MRi (LRP S5 525-56, LRP S3)', 'Zeiss ZF-MRi (LRP S5 318-50)', 'Generic Mildot', 'Generic Milhash', 'Generic Tree (mrad)']);
  for (const r of all) {
    assert.deepEqual(validateReferenceScope(r.referenceScope), {}, r.id);
    assert.ok(r.elements.length > 0 && r.elements.every((e) => e.id), r.id);
    assert.equal(r.illumination.enabled, !r.id.startsWith('generic-') && r.id !== 'hensoldt-mil-hash' && r.id !== 'leupold-pr2-mil', r.id);
  }
  assert.deepEqual(all.map((r) => r.referenceScope), [
    { type: 'ffp', zoomMin: 3, zoomMax: 20, calibrationZoom: 20 },
    { type: 'ffp', zoomMin: 6, zoomMax: 36, calibrationZoom: 36 },
    { type: 'ffp', zoomMin: 6, zoomMax: 36, calibrationZoom: 36 },
    { type: 'ffp', zoomMin: 3, zoomMax: 20, calibrationZoom: 20 },
    { type: 'ffp', zoomMin: 6, zoomMax: 36, calibrationZoom: 36 },
    { type: 'ffp', zoomMin: 3, zoomMax: 20, calibrationZoom: 20 },
    { type: 'ffp', zoomMin: 5, zoomMax: 45, calibrationZoom: 45 },
    { type: 'ffp', zoomMin: 3, zoomMax: 27, calibrationZoom: 27 },
    { type: 'ffp', zoomMin: 5, zoomMax: 25, calibrationZoom: 25 },
    { type: 'ffp', zoomMin: 5, zoomMax: 25, calibrationZoom: 25 },
    { type: 'ffp', zoomMin: 5, zoomMax: 25, calibrationZoom: 25 },
    { type: 'fixed', zoomMin: 4, zoomMax: 4, calibrationZoom: 4 },
    { type: 'fixed', zoomMin: 5, zoomMax: 5, calibrationZoom: 5 },
    { type: 'fixed', zoomMin: 5, zoomMax: 5, calibrationZoom: 5 },
    { type: 'ffp', zoomMin: 5, zoomMax: 25, calibrationZoom: 25 },
    { type: 'ffp', zoomMin: 3.6, zoomMax: 35, calibrationZoom: 35 },
    { type: 'ffp', zoomMin: 4, zoomMax: 14, calibrationZoom: 14 },
    { type: 'ffp', zoomMin: 4, zoomMax: 16, calibrationZoom: 16 },
    ...NIGHTFORCE_SPEC.map(([, zoomMin, zoomMax]) => ({ type: 'ffp', zoomMin, zoomMax, calibrationZoom: zoomMax })),
    { type: 'ffp', zoomMin: 5, zoomMax: 25, calibrationZoom: 25 },
    { type: 'ffp', zoomMin: 5, zoomMax: 30, calibrationZoom: 30 },
    { type: 'ffp', zoomMin: 5, zoomMax: 25, calibrationZoom: 25 },
    { type: 'ffp', zoomMin: 5, zoomMax: 25, calibrationZoom: 25 },
    { type: 'ffp', zoomMin: 3, zoomMax: 15, calibrationZoom: 15 },
    { type: 'ffp', zoomMin: 5, zoomMax: 25, calibrationZoom: 25 },
    { type: 'ffp', zoomMin: 5, zoomMax: 25, calibrationZoom: 25 },
    { type: 'ffp', zoomMin: 5, zoomMax: 25, calibrationZoom: 25 },
    { type: 'ffp', zoomMin: 5, zoomMax: 25, calibrationZoom: 25 },
    { type: 'ffp', zoomMin: 3.6, zoomMax: 18, calibrationZoom: 18 },
    { type: 'ffp', zoomMin: 3, zoomMax: 12, calibrationZoom: 12 },
    { type: 'ffp', zoomMin: 5, zoomMax: 25, calibrationZoom: 25 },
    { type: 'ffp', zoomMin: 3, zoomMax: 18, calibrationZoom: 18 }
  ]);
});
