// Assembly errors (R3.6): a list with line, column and message; activating an entry moves the
// editor cursor to the error.

import type { AsmError } from '../core/assembler';
import { h } from './dom';
import { t, tn } from './i18n';
import { messageText } from './errorText';

export function renderErrors(mount: HTMLElement, errors: readonly AsmError[], onActivate: (e: AsmError) => void): void {
  if (errors.length === 0) {
    mount.replaceChildren();
    return;
  }
  const heading = h('h3', { id: 'errors-heading' }, t('errors.heading', { count: tn('unit.asmError', errors.length) }));
  const list = h('ol', { 'aria-labelledby': 'errors-heading' },
    ...errors.map((e) =>
      h('li', {},
        h('button', { class: 'link', type: 'button', onclick: () => onActivate(e) },
          t('status.errorLine', { line: e.line, column: e.column, message: messageText(e) })))));
  mount.replaceChildren(h('div', { class: 'errors' }, heading, list,
    errors.length >= 50 ? h('p', { class: 'note' }, t('status.errorsShown')) : null));
}
