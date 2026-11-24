// Assembly errors (R3.6): a list with line, column and message; activating an entry moves the
// editor cursor to the error.

import type { AsmError } from '../core/assembler';
import { h, plural } from './dom';

export function renderErrors(mount: HTMLElement, errors: readonly AsmError[], onActivate: (e: AsmError) => void): void {
  if (errors.length === 0) {
    mount.replaceChildren();
    return;
  }
  const heading = h('h3', { id: 'errors-heading' }, `✖ ${plural(errors.length, 'assembly error')}`);
  const list = h('ol', { 'aria-labelledby': 'errors-heading' },
    ...errors.map((e) =>
      h('li', {},
        h('button', { class: 'link', type: 'button', onclick: () => onActivate(e) },
          `Line ${e.line}, column ${e.column}: ${e.message}`))));
  mount.replaceChildren(h('div', { class: 'errors' }, heading, list,
    errors.length >= 50 ? h('p', { class: 'note' }, 'Showing the first 50 errors.') : null));
}
