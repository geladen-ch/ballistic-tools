import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, fireEvent, makeElement } from './helpers/fake-dom.js';
import { warmCatalogs } from './helpers/warm-catalogs.js';

installFakeDom();
const { initI18n, t } = await import('../src/i18n.js');
await initI18n();
await warmCatalogs();
const arsenalView = await import('../src/views/arsenal-view.js');
const { saveUserBullet, loadUserBullets, saveUserRifle, loadUserRifles } = await import('../src/user-library.js');
const { saveRifleState, resetShotStateForTests } = await import('../src/shot-state.js');
const { setPendingBulletPrefill } = await import('../src/arsenal-prefill.js');
const { isEditFormOpen, resetEditFormNavForTests } = await import('../src/edit-form-nav.js');
const { formActions } = await import('./helpers/edit-form-actions.js');

const BULLET = { id: 'b1', name: 'Match 168', manufacturer: 'Acme', caliberM: 0.0078232, massKg: 0.0109, profile: { type: 'bc', bc: 0.45, model: 'G1' } };
const RIFLE = {
  id: 'r1', name: 'Tikka', defaultSightHeightM: 0.045, defaultZeroRangeM: 100, defaultClickUnit: 'mrad',
  defaultClickHorizontalRad: 0.0001, defaultClickVerticalRad: 0.0001,
  cartridges: [{ id: 'c1', name: 'Load A', muzzleVelocity: 800, bulletId: 'b1' }]
};

// What the page scrolled to last.
let scrolledTo = null;
const originalCreateElement = document.createElement;
document.createElement = (tag) => {
  const node = originalCreateElement(tag);
  node.scrollIntoView = () => { scrolledTo = node; };
  return node;
};

let asked = [];
test.beforeEach(() => {
  localStorage.clear();
  resetShotStateForTests();
  resetEditFormNavForTests();
  arsenalView.resetArsenalTabForTests();
  scrolledTo = null;
  asked = [];
  global.confirm = (message) => { asked.push(message); return true; };
  saveUserBullet(BULLET);
  saveUserRifle(RIFLE);
  saveRifleState({ library: { rifleId: 'r1', cartridgeId: 'c1' } });
});

function findAll(node, pred, out = []) {
  if (pred(node)) out.push(node);
  for (const child of node.childNodes || []) findAll(child, pred, out);
  return out;
}
const byId = (node, id) => findAll(node, (n) => n.id === id)[0];
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));
const heading = (container) => findAll(byId(container, 'arsenal-form-page'), (n) => n.tagName === 'H1')[0].textContent;
const editButtons = (node) => findAll(node, (n) => n.tagName === 'BUTTON' && n.getAttribute('data-i18n') === 'arsenal.editButton');

async function mount() {
  const container = makeElement('main');
  const cleanup = arsenalView.mount(container);
  await settle();
  return { container, cleanup };
}
function type(container, id, value) {
  byId(container, id).value = value;
  fireEvent(byId(container, id), 'input');
}

test('a form takes the page over under a header naming what is being done, and gives it back', async () => {
  const { container } = await mount();
  const [editRifle, editCartridge] = editButtons(byId(container, 'arsenal-tab-rifles'));
  const [editBullet] = editButtons(byId(container, 'arsenal-tab-bullets'));
  const cases = [
    [() => fireEvent(byId(container, 'arsenal-add-rifle'), 'click'), t('arsenal.addingRifle')],
    [() => fireEvent(editRifle, 'click'), t('arsenal.editingRifle', { name: 'Tikka' })],
    [() => fireEvent(byId(container, 'arsenal-add-cartridge'), 'click'), t('arsenal.addingCartridge', { rifle: 'Tikka' })],
    [() => fireEvent(editCartridge, 'click'), t('arsenal.editingCartridge', { name: 'Load A', rifle: 'Tikka' })],
    [() => fireEvent(byId(container, 'arsenal-add-bullet'), 'click'), t('arsenal.addingBullet')],
    [() => fireEvent(editBullet, 'click'), t('arsenal.editingBullet', { name: 'Match 168' })],
    [() => fireEvent(byId(container, 'arsenal-add-scope'), 'click'), t('arsenal.addingScope')]
  ];
  for (const [open, expected] of cases) {
    open();
    await settle(); // the cartridge form's bullet list
    assert.equal(heading(container), expected);
    assert.equal(byId(container, 'arsenal-list-page').style.display, 'none');
    fireEvent(formActions().cancelButton, 'click');
    assert.equal(isEditFormOpen(), false);
    assert.notEqual(byId(container, 'arsenal-list-page').style.display, 'none');
    assert.equal(byId(container, 'arsenal-form-page').style.display, 'none');
  }
  assert.deepEqual(asked, [], 'nothing was changed, so nothing is asked');
});

test('Cancel asks before discarding changes, and keeps the form on "no"', async () => {
  const { container } = await mount();
  fireEvent(byId(container, 'arsenal-add-cartridge'), 'click');
  await settle();
  type(container, 'arsenalCartridgeName', 'Load B');
  global.confirm = (message) => { asked.push(message); return false; };
  fireEvent(formActions().cancelButton, 'click');
  assert.deepEqual(asked, [t('arsenal.confirmDiscardChanges')]);
  assert.equal(byId(container, 'arsenalCartridgeName').value, 'Load B');

  global.confirm = () => true;
  fireEvent(formActions().cancelButton, 'click');
  assert.equal(isEditFormOpen(), false);
  assert.equal(loadUserRifles()[0].cartridges.length, 1);
  assert.equal(scrolledTo, byId(container, 'arsenal-add-cartridge'), 'a cancelled add has no item: its Add button');
});

test('a form opened prefilled from a tool asks before it is cancelled', async () => {
  setPendingBulletPrefill({ caliberM: 0.0078232, massKg: 0.01 });
  await mount();
  fireEvent(formActions().cancelButton, 'click');
  assert.equal(asked.length, 1);
});

test('closing a form scrolls to the item', async () => {
  const { container } = await mount();
  const row = (id, text) => findAll(byId(container, id), (n) => n.className === 'arsenal-row row-clickable' || n.className === 'arsenal-row')
    .filter((n) => n.textContent.includes(text)).at(-1);

  fireEvent(editButtons(byId(container, 'arsenal-tab-rifles'))[1], 'click');
  await settle();
  type(container, 'arsenalCartridgeName', 'Load X');
  fireEvent(formActions().saveButton, 'click');
  assert.equal(scrolledTo, row('arsenal-tab-rifles', 'Load X'));

  fireEvent(editButtons(byId(container, 'arsenal-tab-bullets'))[0], 'click');
  type(container, 'arsenalBulletName', 'Match 175');
  fireEvent(formActions().saveButton, 'click');
  assert.equal(scrolledTo, row('arsenal-tab-bullets', 'Match 175'));

  fireEvent(byId(container, 'arsenal-add-rifle'), 'click');
  type(container, 'arsenalRifleName', 'Sako');
  fireEvent(formActions().saveButton, 'click');
  assert.ok(scrolledTo.className.includes('arsenal-active-rifle') && scrolledTo.textContent.includes('Sako'));
});

test('a saved bullet the filters would hide resets them', async () => {
  saveUserBullet({ ...BULLET, id: 'b2', name: 'Other', manufacturer: 'Zeta' });
  const { container } = await mount();
  const filter = byId(container, 'arsenal-manufacturer-filter');
  filter.value = 'Zeta';
  fireEvent(filter, 'change');
  fireEvent(editButtons(byId(container, 'arsenal-tab-bullets'))[0], 'click');
  type(container, 'arsenalBulletManufacturer', 'Acme');
  // The remaining Zeta bullet keeps that filter choice alive.
  saveUserBullet({ ...BULLET, id: 'b3', name: 'Third', manufacturer: 'Zeta' });
  fireEvent(formActions().saveButton, 'click');
  assert.notEqual(byId(container, 'arsenal-manufacturer-filter').value, 'Zeta');
  assert.ok(scrolledTo.textContent.includes('Other'));
  assert.equal(loadUserBullets().find((b) => b.id === 'b2').manufacturer, 'Acme');
});

test('saving a cartridge keeps what changed on its rifle while the form was open', async () => {
  const { container } = await mount();
  fireEvent(editButtons(byId(container, 'arsenal-tab-rifles'))[1], 'click');
  await settle();
  const current = loadUserRifles()[0];
  saveUserRifle({ ...current, name: 'Tikka T3x', cartridges: [...current.cartridges, { id: 'c9', name: 'Synced', muzzleVelocity: 700, bulletId: 'b1' }] });
  type(container, 'arsenalCartridgeName', 'Load X');
  fireEvent(formActions().saveButton, 'click');
  const [rifle] = loadUserRifles();
  assert.equal(rifle.name, 'Tikka T3x');
  assert.deepEqual(rifle.cartridges.map((c) => c.name), ['Load X', 'Synced']);
});

test('leaving the Arsenal closes the form', async () => {
  const { container, cleanup } = await mount();
  fireEvent(byId(container, 'arsenal-add-rifle'), 'click');
  cleanup();
  assert.equal(isEditFormOpen(), false);
});
