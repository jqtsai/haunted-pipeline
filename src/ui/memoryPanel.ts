// Memory (R6.3..R6.5): 16 words from any typed address, with the word value and its 4 bytes.
// mips-subset.md, "Semantics": little-endian (MARS default); show it in the UI.
// Bytes written by the last instruction are marked with "*" as well as a background color.

import { DATA_BASE } from '../core/assembler';
import { INITIAL_SP } from '../core/cpu/registers';
import { h } from './dom';
import { hex32, hex8 } from './format';

export const MEMORY_ROWS = 16;

export interface MemoryView {
  readByte: ((addr: number) => number) | null;
  changedBytes: ReadonlySet<number>;
  sp: number | null;
}

/** Parses "0x10010000", "268500992" or "10010000h"; rounds down to a word boundary. */
export function parseAddress(text: string): number | null {
  const t = text.trim().toLowerCase();
  let v: number;
  if (/^0x[0-9a-f]{1,8}$/.test(t)) v = parseInt(t.slice(2), 16);
  else if (/^[0-9a-f]{1,8}h$/.test(t)) v = parseInt(t.slice(0, -1), 16);
  else if (/^\d{1,10}$/.test(t)) v = Number(t);
  else return null;
  if (v > 0xffffffff) return null;
  return (v & ~3) >>> 0;
}

export function createMemoryPanel(mount: HTMLElement): { render(view: MemoryView): void } {
  let start = DATA_BASE;
  let last: MemoryView = { readByte: null, changedBytes: new Set(), sp: null };

  const input = h('input', { type: 'text', id: 'memory-address', value: hex32(start), 'aria-describedby': 'memory-message', size: 12 });
  const message = h('p', { id: 'memory-message', class: 'form-message', 'aria-live': 'polite' });
  const form = h('form', { class: 'memory-form', novalidate: true },
    h('label', { for: 'memory-address' }, 'Start address'), input, h('button', { type: 'submit' }, 'Show'),
    h('button', { type: 'button', onclick: () => go(DATA_BASE) }, '.data'),
    h('button', { type: 'button', onclick: () => go(last.sp ?? INITIAL_SP) }, '$sp'));
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const addr = parseAddress(input.value);
    if (addr === null) {
      message.textContent = 'Enter an address such as 0x10010000.';
      input.setAttribute('aria-invalid', 'true');
      return;
    }
    go(addr);
  });

  const tbody = h('tbody');
  mount.append(form, message,
    h('div', { class: 'scroll-x', tabindex: '0', role: 'region', 'aria-label': 'Memory words' },
      h('table', {},
        h('caption', {},
          h('strong', {}, 'Little-endian'),
          ': byte +0 is the least significant byte of the word. "*" marks bytes the last instruction wrote.'),
        h('thead', {}, h('tr', {},
          h('th', { scope: 'col' }, 'Address'), h('th', { scope: 'col' }, 'Word (hex)'), h('th', { scope: 'col' }, 'Word (signed)'),
          h('th', { scope: 'col' }, '+0'), h('th', { scope: 'col' }, '+1'), h('th', { scope: 'col' }, '+2'), h('th', { scope: 'col' }, '+3'))),
        tbody)));

  function go(addr: number): void {
    start = (addr & ~3) >>> 0;
    input.value = hex32(start);
    input.removeAttribute('aria-invalid');
    message.textContent = '';
    draw();
  }

  function draw(): void {
    const { readByte, changedBytes } = last;
    const rows: HTMLTableRowElement[] = [];
    for (let r = 0; r < MEMORY_ROWS; r++) {
      const addr = start + r * 4;
      if (addr > 0xfffffffc) break;
      const bytes = [0, 1, 2, 3].map((k) => (readByte === null ? null : readByte(addr + k)));
      const word = bytes.every((b) => b !== null)
        ? ((bytes[0]! | (bytes[1]! << 8) | (bytes[2]! << 16) | (bytes[3]! << 24)) | 0)
        : null;
      const anyChanged = [0, 1, 2, 3].some((k) => changedBytes.has(addr + k));
      const tr = h('tr', { class: anyChanged ? 'is-changed' : '' },
        h('th', { scope: 'row' }, hex32(addr)),
        h('td', {}, word === null ? '–' : hex32(word)),
        h('td', {}, word === null ? '–' : String(word)),
        ...bytes.map((b, k) => {
          const changed = changedBytes.has(addr + k);
          return h('td', { class: changed ? 'is-changed' : '' }, b === null ? '–' : hex8(b), changed ? '*' : '');
        }));
      rows.push(tr);
    }
    tbody.replaceChildren(...rows);
  }

  draw();
  return {
    render(view) {
      last = view;
      draw();
    },
  };
}
