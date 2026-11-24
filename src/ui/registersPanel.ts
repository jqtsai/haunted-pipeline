// Registers (R6.1, R6.2, R4.10): all 32 general registers plus HI, LO and PC, with signed,
// unsigned and hex values. A register changed by the last instruction gets a visible
// "changed" text tag, not just a color (R13.3).

import { HI, LO, REGISTER_NAMES } from '../core/isa';
import { h } from './dom';
import { t } from './i18n';
import { hex32 } from './format';

export interface RegistersView {
  /** 34 values ($0..$31, HI, LO), or null before assembly. */
  regs: readonly number[] | null;
  pc: number | null;
  changed: ReadonlySet<number>;
}

interface Row {
  tr: HTMLTableRowElement;
  tag: HTMLElement;
  signed: HTMLElement;
  unsigned: HTMLElement;
  hex: HTMLElement;
}

export function createRegistersPanel(mount: HTMLElement): { render(view: RegistersView): void } {
  const rows = new Map<number | 'pc', Row>();
  const tbody = h('tbody');
  const makeRow = (key: number | 'pc', name: string, number: string): void => {
    const tag = h('span', { class: 'changed-tag' });
    const signed = h('td');
    const unsigned = h('td');
    const hex = h('td');
    const tr = h('tr', {}, h('th', { scope: 'row' }, name, ' ', tag), h('td', {}, number), signed, unsigned, hex);
    rows.set(key, { tr, tag, signed, unsigned, hex });
    tbody.append(tr);
  };
  REGISTER_NAMES.forEach((name, i) => makeRow(i, `$${name}`, `$${i}`));
  makeRow(HI, 'HI', '');
  makeRow(LO, 'LO', '');
  makeRow('pc', 'PC', '');

  mount.append(
    h('div', { class: 'scroll-x scroll-y registers-wrap', tabindex: '0', role: 'region', 'aria-labelledby': 'h-registers' },
      h('table', {},
        h('caption', {}, t('reg.caption')),
        h('thead', {}, h('tr', {},
          h('th', { scope: 'col' }, t('reg.register')), h('th', { scope: 'col' }, t('reg.number')),
          h('th', { scope: 'col' }, t('reg.signed')), h('th', { scope: 'col' }, t('reg.unsigned')), h('th', { scope: 'col' }, t('reg.hex')))),
        tbody)),
  );

  return {
    render({ regs, pc, changed }) {
      for (const [key, row] of rows) {
        const v = key === 'pc' ? pc : regs?.[key] ?? null;
        const isChanged = key !== 'pc' && changed.has(key);
        row.signed.textContent = v === null ? '–' : String(v | 0);
        row.unsigned.textContent = v === null ? '–' : String(v >>> 0);
        row.hex.textContent = v === null ? '–' : hex32(v);
        row.tag.textContent = isChanged ? t('reg.changed') : '';
        row.tr.classList.toggle('is-changed', isChanged);
      }
    },
  };
}
