// Example picker (R12.1, R12.2). A select plus a Load button: loading only on the button keeps
// keyboard users from replacing their program while browsing the options (on some browsers a
// closed select fires "change" on every arrow key).

import type { Example } from '../examples';
import { h } from './dom';
import { t } from './i18n';

export function createExamplesPicker(mount: HTMLElement, examples: readonly Example[], load: (e: Example) => void): void {
  const select = h('select', { id: 'example-select', 'aria-describedby': 'example-help' },
    ...examples.map((e) => h('option', { value: e.id }, t(`example.${e.id}.title`))));
  const help = h('span', { id: 'example-help', class: 'note' });
  const describe = () => {
    const e = examples.find((x) => x.id === select.value);
    help.textContent = e === undefined ? '' : t(`example.${e.id}.desc`);
  };
  select.addEventListener('change', describe);
  describe();
  mount.append(
    h('div', { class: 'button-row' },
      h('label', { for: 'example-select' }, t('example.label')),
      select,
      h('button', {
        type: 'button',
        onclick: () => {
          const e = examples.find((x) => x.id === select.value);
          if (e !== undefined) load(e);
        },
      }, t('example.load'))),
    help,
  );
}
