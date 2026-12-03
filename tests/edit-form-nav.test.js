import test from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDom, fireEvent, makeElement } from './helpers/fake-dom.js';

installFakeDom();
const { initI18n, t } = await import('../src/i18n.js');
await initI18n();
const nav = await import('../src/edit-form-nav.js');
const { mountNavTabbar } = await import('../src/ui/nav-tabbar.js');
const { mountNavRail } = await import('../src/ui/nav-rail.js');
const { setGunsMode } = await import('../src/guns-nav.js');

// Just enough of a browser's session history: one address, popstate on Back.
function installHistory() {
  const listeners = new Set();
  const entries = [{ state: null }];
  location.hash = '#/guns/arsenal';
  global.window = {
    ...global.window,
    addEventListener: (type, fn) => { if (type === 'popstate') listeners.add(fn); },
    removeEventListener: (type, fn) => { if (type === 'popstate') listeners.delete(fn); }
  };
  global.history = {
    get state() { return entries.at(-1).state; },
    pushState: (state) => entries.push({ state }),
    back: () => { entries.pop(); for (const fn of [...listeners]) fn(); }
  };
  return entries;
}

test.beforeEach(() => nav.resetEditFormNavForTests());

test('Confirm and Cancel replace the rail and the tab bar, Guns\' own included, while a form is open', () => {
  installHistory();
  const tabbar = makeElement('nav');
  const rail = makeElement('aside');
  mountNavTabbar(tabbar);
  mountNavRail(rail);
  setGunsMode(true);
  const asked = [];
  nav.openEditForm({ onConfirm: () => asked.push('confirm'), onCancel: () => asked.push('cancel') });

  for (const buttons of [tabbar.childNodes, rail.childNodes[0].childNodes]) {
    assert.deepEqual(buttons.map((b) => b.textContent), [t('common.confirmButton'), t('common.cancelButton')]);
    for (const button of buttons) fireEvent(button, 'click');
  }
  assert.deepEqual(asked, ['confirm', 'cancel', 'confirm', 'cancel']);

  nav.closeEditForm();
  assert.equal(tabbar.childNodes.length, 3, 'Custom / Arsenal / Done again');
  setGunsMode(false);
});

test('closing the form takes its history entry off again', () => {
  const entries = installHistory();
  nav.openEditForm({ onConfirm() {}, onCancel() {} });
  assert.equal(entries.length, 2);
  nav.closeEditForm();
  assert.equal(entries.length, 1);
  assert.equal(nav.isEditFormOpen(), false);
});

test('Back cancels the form; when the user keeps editing, the next Back asks again', () => {
  const entries = installHistory();
  let keepEditing = true;
  let asked = 0;
  nav.openEditForm({ onConfirm() {}, onCancel: () => { asked++; if (!keepEditing) nav.closeEditForm(); } });
  history.back();
  assert.equal(asked, 1);
  assert.equal(nav.isEditFormOpen(), true);
  assert.equal(entries.length, 2);
  keepEditing = false;
  history.back();
  assert.equal(asked, 2);
  assert.equal(nav.isEditFormOpen(), false);
  assert.equal(entries.length, 1, 'no further entry is taken off');
});

test('Back from something opened on top of the form, or a move to another page, does not cancel it', () => {
  installHistory();
  let asked = 0;
  nav.openEditForm({ onConfirm() {}, onCancel: () => { asked++; } });
  history.pushState({ angleMeter: true });
  history.back();
  assert.equal(asked, 0);
  location.hash = '#/trajectory';
  history.back();
  assert.equal(asked, 0);
});
