// The Confirm/Cancel buttons of whichever full-page editing form is open —
// the real ones, in a tab bar mounted here (the forms have none of their
// own). Import it after installFakeDom() and initI18n().
import { makeElement } from './fake-dom.js';
import { mountNavTabbar } from '../../src/ui/nav-tabbar.js';
import { isEditFormOpen } from '../../src/edit-form-nav.js';

const tabbar = makeElement('nav');
mountNavTabbar(tabbar);

export function formActions() {
  if (!isEditFormOpen()) throw new Error('no editing form is open');
  const [saveButton, cancelButton] = tabbar.childNodes;
  return { saveButton, cancelButton };
}
