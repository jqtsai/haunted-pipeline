// Console output for syscalls 1, 4 and 11 (R7.1..R7.3). New output is appended as new text
// nodes inside a polite live region, so screen readers announce only what is new (R7.9).

import { h } from './dom';
import { t } from './i18n';

export function createConsolePanel(mount: HTMLElement): { render(chunks: readonly string[] | null): void } {
  const output = h('pre', {
    class: 'console-output',
    id: 'console-output',
    role: 'log',
    'aria-live': 'polite',
    'aria-label': t('console.label'),
    tabindex: '0',
  });
  const empty = h('span', { class: 'console-empty' }, t('console.empty'));
  output.append(empty);
  mount.prepend(output);

  let shown = 0;
  let source: readonly string[] | null = null;

  return {
    render(chunks) {
      if (chunks !== source || (chunks?.length ?? 0) < shown) {
        // A new machine or a reset: start over.
        source = chunks;
        shown = 0;
        output.replaceChildren(empty);
      }
      if (chunks === null || chunks.length === shown) return;
      if (shown === 0) empty.remove();
      output.append(chunks.slice(shown).join(''));
      shown = chunks.length;
      output.scrollTop = output.scrollHeight;
    },
  };
}
