// Pipeline timeline (R11, R9.7, R9.8, R8.13).
//
// One row per executed instruction, one column per cycle, stage names as text in the cells,
// "stall" and "flush" cells, and a ghost button where each hazard costs cycles. Rendered as a
// table with role="grid" and a roving tabindex: arrow keys move between cells, Enter or Space
// on a ghost cell selects that hazard. Shows 200 rows per page (timelinePage.ts).

import type { Program } from '../core/assembler';
import type { TraceEntry } from '../core/cpu/trace';
import type { ForwardUse, Hazard, PipelineResult } from '../core/pipeline';
import { h } from './dom';
import { t, tn, formatNumber } from './i18n';
import { uiT } from './i18n/uiCopy';
import { disassemble, labelsByAddress, pseudoMnemonic } from './format';
import { forwardShort, forwardTitle } from './forwardText';
import { ghostSprite } from './ghosts';
import { pageWindow, type PageWindow } from './timelinePage';

const SVG_NS = 'http://www.w3.org/2000/svg';
/** A small arrow, decorative: the path name next to it carries the meaning. */
function forwardArrow(): SVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 10 10');
  svg.setAttribute('class', 'fwd-arrow');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  const path = document.createElementNS(SVG_NS, 'path');
  path.setAttribute('d', 'M1 5h7M5.5 2L8.5 5 5.5 8');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '1.4');
  svg.append(path);
  return svg;
}

/** Stage text for a cell: stage names stay as they are, "stall" and "flush" are translated. */
function stageText(stage: string | undefined): string {
  if (stage === undefined) return '';
  return stage === 'stall' || stage === 'flush' ? t(`stage.${stage}`) : stage;
}
export interface TimelineView {
  program: Program | null;
  trace: readonly TraceEntry[];
  result: PipelineResult | null;
  page: number;
  selected: number | null;
  sentence: (h: Hazard) => string;
  /** Identifies the pipeline settings; when it changes, ghosts that disappeared fade out (v2 R10). */
  settings?: string;
  /** v4 R1.3: the viewed cycle; its column is marked and later cells are dimmed. */
  cycle?: number | null;
}

export interface TimelineActions {
  setPage(page: number): void;
  selectHazard(index: number): void;
  /** v2 R9: download the current page as an SVG file. */
  exportSvg(): void;
}

export interface Timeline {
  render(view: TimelineView): PageWindow | null;
}

export function createTimeline(mount: HTMLElement, actions: TimelineActions): Timeline {
  const prev = h('button', { type: 'button', onclick: () => actions.setPage(current - 1) }, t('tl.prev'));
  const next = h('button', { type: 'button', onclick: () => actions.setPage(current + 1) }, t('tl.next'));
  const exportButton = h('button', { type: 'button', id: 'export-svg', onclick: () => actions.exportSvg() }, t('tl.export'));
  const indicator = h('span', { class: 'timeline-page-indicator', 'aria-live': 'polite' });
  // axe landmark-unique: the scrolling region needs its own name, not the panel heading's.
  const nowChip = h('span', { class: 'now-chip', id: 'tl-now-chip', hidden: true });
  const wrap = h('div', { class: 'timeline-wrap', role: 'region', 'aria-label': t('tl.region') });
  const detail = `${t('tl.noteStrong')}${t('tl.note2')}`;
  mount.append(
    h('div', { class: 'timeline-intro' },
      h('p', { class: 'note' }, uiT('tl.note1')),
      h('details', { class: 'help-disclosure' },
        h('summary', { 'aria-label': `? ${detail}` }, '?'),
        h('p', { class: 'note' }, h('strong', {}, t('tl.noteStrong')), t('tl.note2')))),
    h('div', { class: 'timeline-nav' }, prev, next, exportButton, indicator, nowChip),
    wrap,
  );

  let current = 0;
  let focusKey: string | null = null;
  let labelAt = new Map<number, string>();
  let lastProgram: Program | null = null;
  // v2 R10: ghosts that are new since the last draw float in; rows that lost their ghost after a
  // settings change show a ghost fading out. The CSS turns all of it off for reduced motion.
  let prevGhostKeys = new Set<string>();
  let prevGhostRows = new Set<number>();
  let prevSettings: string | undefined;
  let prevTraceLength = -1;

  function onKeyDown(e: KeyboardEvent): void {
    const cell = (e.target as HTMLElement).closest<HTMLElement>('[data-r]');
    if (cell === null) return;
    const r = Number(cell.dataset['r']);
    const c = Number(cell.dataset['c']);
    const go = (dr: number, dc: number) => {
      const target = wrap.querySelector<HTMLElement>(`[data-r="${r + dr}"][data-c="${c + dc}"]`);
      if (target !== null) {
        e.preventDefault();
        moveFocus(target);
      }
    };
    switch (e.key) {
      case 'ArrowRight': go(0, 1); break;
      case 'ArrowLeft': go(0, -1); break;
      case 'ArrowDown': go(1, 0); break;
      case 'ArrowUp': go(-1, 0); break;
      case 'Home': {
        e.preventDefault();
        const first = wrap.querySelector<HTMLElement>(`[data-r="${r}"][data-c="0"]`);
        if (first) moveFocus(first);
        break;
      }
      case 'End': {
        e.preventDefault();
        const row = wrap.querySelectorAll<HTMLElement>(`[data-r="${r}"]`);
        const last = row[row.length - 1];
        if (last) moveFocus(last);
        break;
      }
      case 'Enter':
      case ' ': {
        const ghost = cell.querySelector<HTMLButtonElement>('button');
        if (ghost !== null) {
          e.preventDefault();
          ghost.click();
        }
        break;
      }
    }
  }

  function moveFocus(target: HTMLElement): void {
    wrap.querySelectorAll<HTMLElement>('[tabindex="0"][data-r]').forEach((el) => el.setAttribute('tabindex', '-1'));
    target.setAttribute('tabindex', '0');
    focusKey = `${target.dataset['r']}:${target.dataset['c']}`;
    target.focus();
  }

  /** Brings the viewed cycle's column into the grid's own scroll area; the page never scrolls. */
  function revealCycle(): void {
    const th = wrap.querySelector<HTMLElement>('thead th.is-now');
    if (th === null) return;
    const instr = wrap.querySelector<HTMLElement>('tbody th[scope="row"]')?.offsetWidth ?? 0;
    const left = th.offsetLeft;
    const right = left + th.offsetWidth;
    // The first column is sticky, so the visible cycle area starts after it.
    if (left - instr < wrap.scrollLeft || right > wrap.scrollLeft + wrap.clientWidth) {
      wrap.scrollLeft = Math.max(0, left - instr - Math.max(0, (wrap.clientWidth - instr - th.offsetWidth) / 2));
    }
  }
  /** Also keeps the rows that are inside the pipeline at the viewed cycle in the grid's visible rows. */
  function revealRows(): void {
    const cells = [...wrap.querySelectorAll<HTMLElement>('tbody td.is-now[class*="stage-"]')];
    const first = cells[0]?.parentElement;
    const last = cells[cells.length - 1]?.parentElement;
    if (first == null || last == null) return;
    const head = wrap.querySelector<HTMLElement>('thead')?.offsetHeight ?? 0;
    const top = first.offsetTop - head;
    const bottom = last.offsetTop + last.offsetHeight;
    if (top < wrap.scrollTop || bottom > wrap.scrollTop + wrap.clientHeight) wrap.scrollTop = Math.max(0, top);
  }
  return {
    render(view) {
      if (view.program !== lastProgram) {
        lastProgram = view.program;
        labelAt = view.program === null ? new Map() : labelsByAddress(view.program.labels);
      }
      if (view.result === null || view.result.rows.length === 0) {
        current = 0;
        prev.disabled = true;
        next.disabled = true;
        prev.hidden = true;
        next.hidden = true;
        indicator.hidden = true;
        exportButton.disabled = true;
        indicator.textContent = '';
        nowChip.hidden = true;
        wrap.replaceChildren(h('p', { class: 'note', style: 'padding: 0.5rem' },
          t(view.program === null ? 'tl.emptyRun' : 'tl.emptyNone')));
        return null;
      }
      const w = pageWindow(view.result, view.page);
      current = w.page;
      const paged = w.pageCount > 1;
      prev.hidden = !paged;
      next.hidden = !paged;
      indicator.hidden = !paged;
      exportButton.disabled = false;
      prev.disabled = w.page === 0;
      next.disabled = w.page >= w.pageCount - 1;
      const total = view.result.rows.length;
      indicator.textContent = paged
        ? t('tl.rows', { from: formatNumber(w.firstRow + 1), to: formatNumber(w.lastRow + 1), total: formatNumber(total), page: w.page + 1, pages: w.pageCount })
        : '';

      // Ghost placement: stall hazards in their first stall cell, control hazards in the flush cell.
      const ghostAt = new Map<string, number>();
      const selectedRows = new Set<number>();
      view.result.hazards.forEach((hz, i) => {
        ghostAt.set(`${hz.consumerSeq}:${hz.atCycle}`, i);
        if (i === view.selected) {
          selectedRows.add(hz.consumerSeq);
          selectedRows.add(hz.producerSeq);
        }
      });

      const nowKeys = new Set<string>(ghostAt.keys());
      const nowRows = new Set<number>(view.result.hazards.map((hz) => hz.consumerSeq));
      const sameRun = view.settings !== undefined && prevSettings !== undefined && view.settings !== prevSettings && view.trace.length === prevTraceLength;
      const exorcised = new Set<number>(sameRun ? [...prevGhostRows].filter((seq) => !nowRows.has(seq)) : []);
      const arrivedBefore = prevGhostKeys;
      prevGhostKeys = nowKeys;
      prevGhostRows = nowRows;
      prevSettings = view.settings;
      prevTraceLength = view.trace.length;
      const now = view.cycle ?? null;
      nowChip.hidden = now === null;
      nowChip.textContent = now === null ? '' : t('tl.nowLabel', { n: now });
      const cycles: number[] = [];
      for (let c = w.firstCycle; c <= w.lastCycle; c++) cycles.push(c);
      const head = h('tr', {},
        h('th', { scope: 'col' }, t('tl.instruction')),
        ...cycles.map((c) => h('th', {
          scope: 'col',
          'aria-label': t('tl.cycle', { n: c }),
          'aria-current': c === now ? 'step' : null,
          class: c === now ? 'is-now' : c > (now ?? Infinity) ? 'is-future' : null,
        }, String(c))));

      const body = w.rows.map((row, ri) => {
        const entry = view.trace[row.seq]!;
        const pseudo = pseudoMnemonic(entry.instr);
        const gone = exorcised.has(row.seq) ? ghostSprite('decorative') : null;
        if (gone !== null) {
          gone.classList.add('ghost-exorcised');
          gone.addEventListener('animationend', () => gone.remove());
        }
        const label = h('th', { scope: 'row', 'data-r': ri, 'data-c': 0, tabindex: '-1', title: entry.instr.fromPseudo ?? '' },
          h('span', { class: 'mono' }, `L${entry.line} `),
          disassemble(entry.instr, labelAt),
          pseudo === null ? null : h('span', { class: 'pseudo-tag' }, t('tl.from', { pseudo })),
          gone);
        const byCycle = new Map(row.cells.map((c) => [c.cycle, c.stage]));
        const fwdAt = new Map<number, ForwardUse[]>();
        for (const f of row.forwards) fwdAt.set(f.cycle, [...(fwdAt.get(f.cycle) ?? []), f]);
        const tds = cycles.map((cycle, ci) => {
          const stage = byCycle.get(cycle);
          const when = cycle === now ? ' is-now' : now !== null && cycle > now ? ' is-future' : '';
          const td = h('td', { 'data-r': ri, 'data-c': ci + 1, tabindex: '-1', class: `${stage ? `stage-${stage.toLowerCase()}` : ''}${when}`.trim() });
          const hi = ghostAt.get(`${row.seq}:${cycle}`);
          if (hi !== undefined) {
            const hz = view.result!.hazards[hi]!;
            td.append(h('button', {
              type: 'button',
              class: arrivedBefore.has(`${row.seq}:${cycle}`) ? 'ghost-button' : 'ghost-button ghost-arrive',
              tabindex: '-1',
              // axe label-content-name-mismatch: the name must start with the visible text ("stall").
              'aria-label': `${stageText(stage)}, ${view.sentence(hz)}`,
              'aria-pressed': String(hi === view.selected),
              title: view.sentence(hz),
              onclick: () => actions.selectHazard(hi),
            }, // v7 design 2: the word is too long for a cell in some languages, so the drawing is shown alone
            // and the word stays as text for assistive technology (and in the accessible name).
            ghostSprite(hz.kind), h('span', { class: 'visually-hidden' }, stageText(stage))));
          } else if (stage !== undefined) {
            const uses = fwdAt.get(cycle);
            if (uses === undefined) td.textContent = stageText(stage);
            else {
              // v2 R4: the forwarding path used to deliver the value, as text plus a small arrow.
              // Narrow cell: a short visible label, the full path in the tooltip and the accessible name.
              const full = forwardTitle(uses, view.trace);
              td.append(h('span', {}, stageText(stage)), h('span', { class: 'fwd', 'aria-hidden': 'true' }, forwardArrow(), forwardShort(uses)),
                h('span', { class: 'visually-hidden' }, `. ${full}`));
              td.classList.add('has-forward');
              td.setAttribute('title', full);
            }
          }
          return td;
        });
        return h('tr', { class: selectedRows.has(row.seq) ? 'is-selected' : '' }, label, ...tds);
      });

      const colgroup = h('colgroup', {}, h('col', { class: 'col-instr' }), ...cycles.map(() => h('col', { class: 'col-cycle' })));
      const table = h('table', {
        class: 'timeline',
        style: `width: calc(var(--tl-instr) + ${cycles.length} * var(--tl-cycle))`,
        role: 'grid',
        'aria-readonly': 'true',
        'aria-rowcount': String(total + 1),
        'aria-describedby': 'timeline-help',
      },
      h('caption', { class: 'visually-hidden' }, t('tl.caption', { count: tn('unit.instruction', total), from: w.firstCycle, to: w.lastCycle })),
      colgroup,
      h('thead', {}, head),
      h('tbody', {}, ...body));
      table.addEventListener('keydown', onKeyDown);

      const hadFocus = wrap.contains(document.activeElement);
      wrap.replaceChildren(
        h('p', { id: 'timeline-help', class: 'visually-hidden' },
          t('tl.help')),
        table);

      // Restore the roving tabindex (and focus, if the grid had it).
      let target = focusKey === null ? null : wrap.querySelector<HTMLElement>(`[data-r="${focusKey.split(':')[0]}"][data-c="${focusKey.split(':')[1]}"]`);
      if (view.selected !== null) {
        const sel = view.result.hazards[view.selected];
        const btn = sel === undefined ? null : wrap.querySelector<HTMLElement>('.ghost-button[aria-pressed="true"]');
        if (btn !== null) target = btn.closest('td');
      }
      target ??= wrap.querySelector<HTMLElement>('[data-r="0"][data-c="0"]');
      if (target !== null) {
        target.setAttribute('tabindex', '0');
        if (hadFocus) target.focus({ preventScroll: true });
        else if (view.selected !== null) {
          // Scroll the grid (not the page) so the selected ghost is visible.
          wrap.scrollLeft = Math.max(0, target.offsetLeft - wrap.clientWidth / 2);
          wrap.scrollTop = Math.max(0, (target.parentElement as HTMLElement).offsetTop - wrap.clientHeight / 2);
        }
      }
      if (now !== null) {
        revealCycle();
        revealRows();
      }
      return w;
    },
  };
}
