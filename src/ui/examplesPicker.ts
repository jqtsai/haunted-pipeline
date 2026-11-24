// Example picker (R12.1, R12.2). A select plus a Load button: loading only on the button keeps
// keyboard users from replacing their program while browsing the options (on some browsers a
// closed select fires "change" on every arrow key).

import type { Example } from '../examples';
import { h } from './dom';

export function createExamplesPicker(mount: HTMLElement, examples: readonly Example[], load: (e: Example) => void): void {
  const select = h('select', { id: 'example-select', 'aria-describedby': 'example-help' },
    ...examples.map((e) => h('option', { value: e.id }, e.title)));
  const help = h('span', { id: 'example-help', class: 'note' });
  const describe = () => {
    help.textContent = examples.find((e) => e.id === select.value)?.description ?? '';
  };
  select.addEventListener('change', describe);
  describe();
  mount.append(
    h('div', { class: 'button-row' },
      h('label', { for: 'example-select' }, 'Example program'),
      select,
      h('button', {
        type: 'button',
        onclick: () => {
          const e = examples.find((x) => x.id === select.value);
          if (e !== undefined) load(e);
        },
      }, 'Load example')),
    help,
  );
}
