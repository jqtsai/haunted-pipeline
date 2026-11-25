// Floating-point registers (v4 R2.6): $f0..$f31 with the hex bits and the value as a float; every
// even register also shows the even/odd pair as a double (mips-subset.md: a double is an even/odd
// pair, even = low word), plus the 8 condition flags. Values use Java text, as MARS prints them.
import { formatDouble, formatFloat } from '../core/cpu/javaFormat';
import { h } from './dom';
import { t } from './i18n';
import { hex32 } from './format';

export interface FpRegistersView {
  /** Raw bits of $f0..$f31, or null before assembly. */
  fp: readonly number[] | null;
  flags: number;
  changed: ReadonlySet<number>;
}
export function createFpRegistersPanel(mount: HTMLElement): { render(view: FpRegistersView): void } {
  const rows: { tr: HTMLTableRowElement; tag: HTMLElement; hex: HTMLElement; single: HTMLElement; dbl: HTMLElement }[] = [];
  const tbody = h('tbody');
  for (let n = 0; n < 32; n++) {
    const tag = h('span', { class: 'changed-tag' });
    const hex = h('td', { class: 'mono' });
    const single = h('td');
    const dbl = h('td', { class: n % 2 === 1 ? 'note' : '' });
    const tr = h('tr', {}, h('th', { scope: 'row' }, `$f${n}`, ' ', tag), hex, single, dbl);
    rows.push({ tr, tag, hex, single, dbl });
    tbody.append(tr);
  }
  const flags = h('p', { class: 'note', id: 'fp-flags' });
  mount.append(
    h('div', { class: 'scroll-x scroll-y registers-wrap', tabindex: '0', role: 'region', 'aria-labelledby': 'h-fpregisters' },
      h('table', {},
        h('caption', {}, t('fpr.caption')),
        h('thead', {}, h('tr', {},
          h('th', { scope: 'col' }, t('fpr.register')), h('th', { scope: 'col' }, t('fpr.hex')),
          h('th', { scope: 'col' }, t('fpr.float')), h('th', { scope: 'col' }, t('fpr.double')))),
        tbody)),
    flags,
  );
  return {
    render({ fp, flags: f, changed }) {
      rows.forEach((row, n) => {
        const v = fp?.[n] ?? null;
        const isChanged = changed.has(n);
        row.hex.textContent = v === null ? '–' : hex32(v);
        row.single.textContent = v === null ? '–' : formatFloat(v);
        row.dbl.textContent = v === null ? '–' : n % 2 === 0 ? formatDouble({ lo: v, hi: fp![n + 1]! }) : t('fpr.highWord', { reg: `$f${n - 1}` });
        row.tag.textContent = isChanged ? t('reg.changed') : '';
        row.tr.classList.toggle('is-changed', isChanged);
      });
      flags.textContent = t('fpr.flags', { flags: fp === null ? '–' : Array.from({ length: 8 }, (_, i) => (f >>> i) & 1).join(' ') });
    },
  };
}
