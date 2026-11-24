// Program editor: a plain textarea with a line-number gutter and line bands for the current
// instruction and the selected hazard (design.md §8, decision 9).
// R13.5: Tab is left to the browser, so keyboard focus is never trapped in the editor.
// R12.6: accepts pasted or typed programs up to 200 KB.

import { h } from './dom';

export const MAX_SOURCE_CHARS = 200 * 1024;

export interface Editor {
  readonly textarea: HTMLTextAreaElement;
  getValue(): string;
  setValue(value: string): void;
  setCurrentLine(line: number | null): void;
  setHighlights(lines: readonly number[]): void;
  setErrorLines(lines: readonly number[]): void;
  /** Moves the cursor to a line (and column) and scrolls it into view. */
  revealLine(line: number, column?: number): void;
}

export function createEditor(mount: HTMLElement, onChange: (value: string) => void): Editor {
  const gutter = h('div', { class: 'editor-gutter', 'aria-hidden': 'true' });
  const bands = h('div', { class: 'editor-bands', 'aria-hidden': 'true' });
  const textarea = h('textarea', {
    id: 'editor-input',
    spellcheck: 'false',
    autocapitalize: 'off',
    autocomplete: 'off',
    wrap: 'off',
    maxlength: MAX_SOURCE_CHARS,
    'aria-describedby': 'editor-help',
  });
  mount.append(
    h('label', { for: 'editor-input', class: 'visually-hidden' }, 'MIPS assembly source'),
    h('div', { class: 'editor' }, gutter, h('div', { class: 'editor-body' }, bands, textarea)),
    h('p', { id: 'editor-help', class: 'note' },
      'Paste the program you wrote for class, or load an example. Tab moves to the next control; the editor does not insert tabs. Up to 200 KB.'),
  );

  let lineCount = 0;
  let current: number | null = null;
  let highlights: number[] = [];
  let errorLines: number[] = [];

  const lineHeight = (): number => parseFloat(getComputedStyle(textarea).lineHeight) || 21;
  const paddingTop = (): number => parseFloat(getComputedStyle(textarea).paddingTop) || 8;

  /** Lines that currently carry a marker class, so updates touch only those rows. */
  let marked: number[] = [];

  /** Called when the text changes: rebuilds the line numbers if the line count changed. */
  function syncLineCount(): void {
    let count = 1;
    const v = textarea.value;
    for (let i = v.indexOf('\n'); i !== -1; i = v.indexOf('\n', i + 1)) count += 1;
    if (count === lineCount) return;
    lineCount = count;
    const frag = document.createDocumentFragment();
    for (let i = 1; i <= count; i++) frag.append(h('div', {}, String(i)));
    gutter.replaceChildren(frag);
    marked = [];
  }

  function renderGutter(): void {
    const rows = gutter.children;
    for (const l of marked) if (rows[l - 1]) rows[l - 1]!.className = '';
    const next: number[] = [];
    const mark = (line: number, cls: string) => {
      const row = rows[line - 1];
      if (row === undefined) return;
      row.classList.add(cls);
      next.push(line);
    };
    for (const l of errorLines) mark(l, 'is-error');
    for (const l of highlights) mark(l, 'is-highlight');
    if (current !== null) mark(current, 'is-current');
    marked = next;
    gutter.scrollTop = textarea.scrollTop;
  }

  function renderBands(): void {
    const lh = lineHeight();
    const top = paddingTop() - textarea.scrollTop;
    const band = (line: number, cls: string) => h('div', { class: cls, style: `top:${top + (line - 1) * lh}px` });
    bands.replaceChildren(
      ...highlights.map((l) => band(l, 'is-highlight')),
      ...(current === null ? [] : [band(current, 'is-current')]),
    );
  }

  const render = (): void => {
    renderGutter();
    renderBands();
  };

  textarea.addEventListener('input', () => {
    syncLineCount();
    render();
    onChange(textarea.value);
  });
  textarea.addEventListener('scroll', () => {
    gutter.scrollTop = textarea.scrollTop;
    renderBands();
  });

  return {
    textarea,
    getValue: () => textarea.value,
    setValue(value) {
      textarea.value = value.slice(0, MAX_SOURCE_CHARS);
      textarea.scrollTop = 0;
      syncLineCount();
      render();
    },
    setCurrentLine(line) {
      if (line === current) return;
      current = line;
      render();
    },
    setHighlights(lines) {
      highlights = [...new Set(lines)];
      render();
    },
    setErrorLines(lines) {
      errorLines = [...lines];
      render();
    },
    revealLine(line, column = 1) {
      const lines = textarea.value.split('\n');
      let index = 0;
      for (let i = 0; i < Math.min(line - 1, lines.length); i++) index += lines[i]!.length + 1;
      index += Math.max(0, Math.min(column - 1, (lines[line - 1] ?? '').length));
      textarea.focus();
      textarea.setSelectionRange(index, index);
      textarea.scrollTop = Math.max(0, (line - 1) * lineHeight() - textarea.clientHeight / 3);
      render();
    },
  };
}
