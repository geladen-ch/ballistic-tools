// The "a full-page editing form is open" mode (the Arsenal's forms, see
// arsenal-view.js): nav-rail.js/nav-tabbar.js replace their whole content
// with Confirm/Cancel while it is on, app.js hides the top bar, and Back
// closes the form instead of leaving the page.
//
// Back works through a history entry pushed when the form opens, at the
// same address, so the router never notices; the entry is taken off again
// when the form closes any other way.
let handlers = null;
let entryId = null;
let entryHash = null;
const listeners = new Set();

export function isEditFormOpen() {
  return handlers !== null;
}

export function onEditFormChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

function notify() {
  listeners.forEach((fn) => fn(isEditFormOpen()));
}

function pushEntry() {
  if (!globalThis.history?.pushState) return;
  // Unique across reloads: a reload keeps the entry's state but not the form.
  entryId = `${Date.now()}-${Math.random()}`;
  entryHash = location.hash;
  // Set on the page's own entry, so that coming back to it doesn't scroll
  // away from the item the view has just scrolled to.
  history.scrollRestoration = 'manual';
  history.pushState({ editForm: entryId }, '');
}

// Once the browser is done going back to the page's own entry.
function restoreScrollRestoration() {
  setTimeout(() => { history.scrollRestoration = 'auto'; });
}

const onFormEntry = () => globalThis.history?.state?.editForm === entryId;

function onPopState() {
  if (!handlers) return;
  // Back from something opened on top of the form, or a move to another
  // page, whose own unmounting closes the form.
  if (onFormEntry() || location.hash !== entryHash) return;
  requestEditCancel();
  // The user chose to keep editing.
  if (handlers) pushEntry();
}

// `onConfirm()` saves and closes the form, or leaves it open while
// something in it is wrong; `onCancel()` closes it, or leaves it open when
// the user decides to keep editing. Both close it through closeEditForm().
export function openEditForm({ onConfirm, onCancel }) {
  closeEditForm();
  handlers = { onConfirm, onCancel };
  pushEntry();
  globalThis.window?.addEventListener?.('popstate', onPopState);
  notify();
}

export function closeEditForm() {
  if (!handlers) return;
  handlers = null;
  globalThis.window?.removeEventListener?.('popstate', onPopState);
  if (entryId) {
    if (onFormEntry()) {
      globalThis.window?.addEventListener?.('popstate', restoreScrollRestoration, { once: true });
      history.back();
    } else if (location.hash === entryHash) {
      restoreScrollRestoration();
    }
  }
  entryId = null;
  notify();
}

export function requestEditConfirm() {
  handlers?.onConfirm();
}

export function requestEditCancel() {
  handlers?.onCancel();
}

export function resetEditFormNavForTests() {
  handlers = null;
  entryId = null;
}
