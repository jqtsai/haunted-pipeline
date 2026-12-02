// Start view (v9, plain): a short page in front of the full simulator for a student who finds MIPS complicated.
// One picture (5 stations), one 7-line example with a caption beside every line, one Run button, then two plain
// sentences, a timeline that marks the one waiting cell, and one button that really swaps two lines and runs the
// simulator again. Every number comes from analysis.ts (the real assembler, simulator and pipeline model); no
// sentence holds a number as a literal. Accessibility rules: native elements, a table with a caption and scoped
// headers, visible text for every cue, no colour-only meaning, focus moves to the result after Run.
// The v8 sentence helpers below (groupSentence ... compareSentence) are no longer drawn by the page. They stay
// exported (copy.test.ts still fills them in seven languages) until a later cleanup removes them.
import { registerName } from '../../core/isa';
import { h, clear } from '../dom';
import { formatNumber, t, tn } from '../i18n';
import { ghostSprite } from '../ghosts';
import { analyze, ghostCells, swapLines, type GhostGroup, type Setting, type StartAnalysis } from './analysis';
import { sT } from './copy';
import { resultOf, sameResult, type RoomId } from './rooms';
import { mountRoom, type PlayableRoom, type RoomSnapshot, type RoomView } from './roomsView';
import { sR } from './roomsCopy';
const STAGES = ['IF', 'ID', 'EX', 'MEM', 'WB'] as const;
/** Same breakpoint as the side-by-side grid in theme.css (.start-work.is-ran). */
const SIDE_BY_SIDE = '(min-width: 64rem)';
export interface StartHost {
  source: string;
  /** Called with the program when the student opens the full simulator. */
  openFull(source: string): void;
  announce(message: string): void;
  /** v10: the room to open first (`?record=1&room=2`). Room 1, the guided demo, when absent. */
  room?: RoomId;
}
export interface StartState {
  ran: boolean;
  /** Whether the two lines are swapped (the demo's fix is shown). */
  swapped?: boolean;
  /** v10: the room shown (1 when absent) and, in rooms 2 and 3, where the player is in it. */
  room?: RoomId;
  roomState?: RoomSnapshot;
}
export interface StartView {
  /** Draws the page again (a language change). Keeps what has been run. */
  refresh(): void;
  destroy(): void;
  /** Runs the program. `focusResult` moves focus to the result, as the Run button does; the tour keeps its own focus. */
  run(focusResult: boolean): void;
  /** v10: shows room 2 or 3 as the tour's rooms stop does. The tour puts the start view back with restore(). */
  showRoom(room: PlayableRoom): void;
  /** What the tour puts back when it closes. */
  snapshot(): StartState;
  restore(state: StartState): void;
}
/** One plain sentence for a ghost group. Same line twice means the line waits for an earlier step of itself. */
export function groupSentence(g: GhostGroup): string {
  const reg = g.register === null ? '' : registerName(g.register);
  const p = formatNumber(g.producerLine);
  const c = formatNumber(g.consumerLine);
  // Same line twice: a pseudo-instruction (ble = slt + beq) waits for its own first half. Name both halves,
  // because the timeline shows them as two rows with the same line number.
  const self = g.producerLine === g.consumerLine;
  const halves = { c, reg, pseudo: g.pseudo ?? g.consumerOp, pop: g.producerOp, cop: g.consumerOp };
  switch (g.kind) {
    case 'load-use': return sT('g.load', { c, reg, p });
    case 'branch-data': return self ? sT('g.branchSelf', halves) : sT('g.branch', { c, reg, p });
    case 'raw': return self ? sT('g.rawSelf', halves) : sT('g.raw', { c, reg, p });
    default: return sT('g.flush', { p });
  }
}
/** The source lines a group points at. */
export function groupLines(g: GhostGroup): number[] {
  if (g.kind === 'control' || g.kind === 'mispredict') return [g.producerLine];
  return [...new Set([g.producerLine, g.consumerLine])];
}
/** "It happens 9 times (9 cycles lost in total)." */
export function timesSentence(g: GhostGroup): string {
  return sT(g.count === 1 ? 'g.times.one' : 'g.times.other', { n: formatNumber(g.count), lost: tn('unit.cycle', g.lost) });
}
export function resultSentence(a: StartAnalysis, s: Setting): string {
  return sT('result', { loops: formatNumber(a.loops), cycles: tn('unit.cycle', s.cycles), ghosts: tn('unit.ghost', s.ghosts) });
}
export function compareSentence(on: Setting, off: Setting): string {
  return sT('compare', { g1: formatNumber(on.ghosts), g2: formatNumber(off.ghosts), c1: formatNumber(on.cycles), c2: formatNumber(off.cycles) });
}
/** "12 ticks". The plain word for a pipeline cycle. */
export function ticks(n: number): string {
  return sT(n === 1 ? 'tick.one' : 'tick.other', { n: formatNumber(n) });
}
function lineCount(n: number): string {
  return sT(n === 1 ? 'lines.one' : 'lines.other', { n: formatNumber(n) });
}
/** "7 lines. With no waiting it takes 11 ticks (engineers say cycle). This program took 12 ticks. 1 tick was wasted: that is the ghost." */
export function plainResult(a: Pick<StartAnalysis, 'ideal'> & { on: Pick<Setting, 'cycles' | 'ghosts'> }, lines: number): string {
  const lost = a.on.ghosts;
  const head = sT('plain.result', { lines: lineCount(lines), ideal: ticks(a.ideal), cycles: ticks(a.on.cycles) });
  const tail = lost === 0 ? sT('plain.none') : sT(lost === 1 ? 'plain.lost.one' : 'plain.lost.other', { lost: ticks(lost) });
  // Chinese and Japanese sentences end in a full stop that already leaves a gap.
  return head.endsWith('。') ? `${head}${tail}` : `${head} ${tail}`;
}
/** "Line 4 needs the value line 3 is still bringing back from memory, so it waits 1 tick." */
export function waitSentence(g: GhostGroup): string {
  const c = formatNumber(g.consumerLine);
  const p = formatNumber(g.producerLine);
  const t1 = ticks(g.lost);
  if (g.kind === 'load-use') return sT('wait.load', { c, p, ticks: t1 });
  if (g.kind === 'raw' || g.kind === 'branch-data') return sT('wait.other', { c, p, ticks: t1 });
  return sT('wait.jump', { p, ticks: t1 });
}
/**
 * After the move: what changed, then why. Every number comes from the two analyses (before and after); the
 * sentence is chosen by the count (1 or not), never by the plural category, because zh, ja, ko and vi have one.
 */
export function movedSentences(before: Pick<Setting, 'cycles' | 'ghosts'>, after: Pick<Setting, 'cycles' | 'ghosts'>): [string, string] {
  const p = { from: ticks(before.cycles), to: formatNumber(after.cycles), lost: ticks(after.ghosts) };
  const head = after.ghosts > 0 ? sT('fix.left', p) : sT(before.ghosts === 1 ? 'fix.done.one' : 'fix.done.other', p);
  return [head, sT(before.ghosts - after.ghosts === 1 ? 'fix.used.one' : 'fix.used.other')];
}
/** The demo: swap the waiting line with the line after it, then run the real simulator on the new order. */
export interface Fix {
  /** The line that moves up (the one after the waiting line). */
  line: number;
  source: string;
  after: StartAnalysis;
}
export interface Plan {
  base: StartAnalysis;
  fix: Fix | null;
}
/** The base run and, when it helps, the move that the page offers (v9 design, property P2). */
export function planFix(source: string): { ok: true; value: Plan } | { ok: false; message: string } {
  const r = analyze(source);
  if (!r.ok) return r;
  const first = r.value.on.groups[0];
  let fix: Fix | null = null;
  if (first !== undefined && first.kind !== 'control' && first.kind !== 'mispredict') {
    const swapped = swapLines(source, first.consumerLine, first.consumerLine + 1);
    const after = swapped === null ? null : analyze(swapped);
    // Offered only when the real simulator says it helps, the same instructions run and the answer is the same (v10 P10).
    const before = swapped === null ? null : resultOf(source);
    const answer = swapped === null ? null : resultOf(swapped);
    if (swapped !== null && after?.ok === true && after.value.on.cycles < r.value.on.cycles && after.value.instructions === r.value.instructions
      && before !== null && answer !== null && sameResult(before, answer)) {
      fix = { line: first.consumerLine + 1, source: swapped, after: after.value };
    }
  }
  return { ok: true, value: { base: r.value, fix } };
}
/** The text of a source line without its label and extra spaces: "li $t0, 5". */
const plainLine = (text: string): string => text.replace(/^\s*\w+:/, '').trim().replace(/\s+/g, ' ');
const mnemonic = (text: string): string => plainLine(text).split(' ')[0] ?? '';
function stageText(stage: string): string {
  if (stage === 'stall') return sT('cell.wait');
  if (stage === 'flush') return t('stage.flush');
  return sT(`stage.${stage}` as 'stage.IF');
}
function timeline(a: StartAnalysis, s: Setting, lines: readonly string[], moved: number | null): HTMLElement {
  const rows = s.result.rows;
  const first = Math.min(...rows.map((r) => r.cells[0]!.cycle));
  const last = Math.max(...rows.map((r) => r.cells[r.cells.length - 1]!.cycle));
  const cycles: number[] = [];
  for (let c = first; c <= last; c++) cycles.push(c);
  const head = h('tr', {}, h('th', { scope: 'col' }, t('tl.instruction')),
    ...cycles.map((c) => h('th', { scope: 'col', 'aria-label': t('tl.cycle', { n: c }) }, String(c))));
  const numbered = ghostCells(s);
  // The cell that hands over the value the waiting line needs: the producer's cell in the cycle the wait starts.
  const sources = new Map<string, number>();
  for (const g of s.groups) {
    if (g.kind === 'control' || g.kind === 'mispredict') continue;
    const hz = s.result.hazards[g.indices[0]!]!;
    // The value is ready at the end of the producer's last stage before the waiting line's own ID finishes: the tick
    // just after the wait (for a load, its MEM).
    sources.set(`${hz.producerSeq}:${hz.atCycle + hz.cyclesLost}`, hz.consumerLine);
  }
  // The line that waits in each tick: the line behind it holds its place in line (same stage twice in a row).
  const waiting = new Map<number, number>();
  for (const row of rows) for (const c of row.cells) if (c.stage === 'stall' && !waiting.has(c.cycle)) waiting.set(c.cycle, a.trace[row.seq]!.line);
  const body = rows.map((row) => {
    const e = a.trace[row.seq]!;
    const byCycle = new Map(row.cells.map((c) => [c.cycle, c.stage]));
    return h('tr', {},
      // Only the line number and the instruction name show (the code sits right beside the table); the whole line is
      // in the accessible name and the tooltip.
      h('th', { scope: 'row', class: e.line === moved ? 'is-moved-row' : null, title: `L${e.line} ${plainLine(lines[e.line - 1] ?? '')}` },
        h('span', { class: 'mono' }, `L${e.line} ${mnemonic(lines[e.line - 1] ?? '')}`),
        h('span', { class: 'visually-hidden' }, ` ${plainLine(lines[e.line - 1] ?? '').split(' ').slice(1).join(' ')}`),
        e.line === moved ? h('span', { class: 'start-tag start-moved' }, sT('moved')) : null),
      ...cycles.map((c) => {
        const stage = byCycle.get(c);
        if (stage === undefined) return h('td', {});
        const behind = waiting.get(c - 1);
        if (stage !== 'stall' && stage !== 'flush' && stage === byCycle.get(c - 1) && behind !== undefined && behind !== e.line) {
          // Held in line: the same stage a second time because the line ahead is waiting. Not a ghost, not counted.
          const name = sT('cell.heldName', { c: formatNumber(behind) });
          return h('td', { class: 'is-held', title: name },
            h('span', { 'aria-hidden': 'true' }, sT('cell.held')), h('span', { class: 'visually-hidden' }, name));
        }
        const ghost = stage === 'stall' || stage === 'flush';
        const n = ghost ? numbered.get(`${row.seq}:${c}`) : undefined;
        const to = sources.get(`${row.seq}:${c}`);
        const cls = [`stage-${stage.toLowerCase()}`, n === undefined ? '' : 'has-number', to === undefined ? '' : 'is-source'].filter(Boolean).join(' ');
        // A ghost shows its number as text (not colour alone) and says it to screen readers; the value's
        // sender shows an arrow and the line it goes to.
        return h('td', { class: cls }, ghost ? ghostSprite(stage === 'stall' ? 'stall' : 'flush') : null, stageText(stage),
          n === undefined ? null : h('span', { class: 'start-gn', 'aria-hidden': 'true' }, String(n)),
          n === undefined ? null : h('span', { class: 'visually-hidden' }, ` ${sT('ghostTag', { n })}`),
          to === undefined ? null : h('span', { class: 'start-arrow', 'aria-hidden': 'true' }, `↓L${formatNumber(to)}`),
          to === undefined ? null : h('span', { class: 'visually-hidden' }, ` ${sT('cell.source', { c: formatNumber(to) })}`));
      }));
  });
  return h('div', { class: 'start-scroll table-wrap', role: 'region', tabindex: '0', 'aria-labelledby': 'start-tl-h' },
    h('table', { class: 'timeline start-timeline', style: `min-width: calc(var(--tl-instr) + ${cycles.length} * var(--tl-cycle))` }, h('caption', {}, sT('timelineNote')),
      h('colgroup', {}, h('col', { class: 'col-instr' }), ...cycles.map(() => h('col', { class: 'col-cycle' }))),
      h('thead', {}, head), h('tbody', {}, ...body)));
}
/** The picture: 5 stations in a row, three real lines of the program standing in the first three. */
function stations(lines: readonly string[]): HTMLElement {
  const stage = (s: (typeof STAGES)[number], i: number): HTMLElement => {
    const text = lines[2 - i];
    return h('li', { class: 'start-station' },
      h('span', { class: 'start-chip', 'aria-hidden': 'true' }, i <= 2 && text !== undefined ? mnemonic(text) : ''),
      h('strong', {}, sT(`stage.${s}`)),
      h('span', { class: 'mono start-code-name' }, s));
  };
  return h('section', { class: 'start-card start-line-card', 'aria-labelledby': 'start-steps-h', id: 'start-steps-card' },
    h('h2', { id: 'start-steps-h', class: 'visually-hidden' }, sT('stepsHeading')),
    h('figure', { class: 'start-figure' },
      h('ol', { class: 'start-stations' }, ...STAGES.map(stage)),
      h('figcaption', {}, sT('beltCaption'))),
    h('p', { class: 'start-ghost-intro' }, ghostSprite('stall'), h('span', {}, sT('ghostIntro'))));
}
export function mountStartView(mount: HTMLElement, host: StartHost): StartView {
  const original = host.source.replace(/\n+$/, '').split('\n');
  let room: RoomId = host.room ?? 1;
  let roomView: RoomView | null = null;
  let roomState: RoomSnapshot | undefined;
  let plan: Plan | null = null;
  let failure: string | null = null;
  let ran = false;
  let swapped = false;
  const shown = (): StartAnalysis | null => (plan === null ? null : swapped && plan.fix !== null ? plan.fix.after : plan.base);
  const currentSource = (): string => (swapped && plan?.fix != null ? plan.fix.source : host.source);
  /** Which caption goes with which displayed line: the captions travel with their lines when two are swapped. */
  const captionIndex = (): number[] => {
    const order = original.map((_, i) => i);
    const f = plan?.fix;
    if (swapped && f != null) {
      const a = f.line - 2;
      [order[a], order[a + 1]] = [order[a + 1]!, order[a]!];
    }
    return order;
  };
  const run = (): void => {
    const r = planFix(host.source);
    ran = true;
    swapped = false;
    if (r.ok) { plan = r.value; failure = null; } else { plan = null; failure = r.message; }
  };
  const fixSentences = (): [string, string] | null => (plan?.fix == null ? null : movedSentences(plan.base.on, plan.fix.after.on));
  const sentence = (): string => {
    const a = shown();
    if (a === null || plan === null) return '';
    const fix = swapped ? fixSentences() : null;
    return fix !== null ? `${fix[0]} ${fix[1]}` : plainResult(a, original.length);
  };
  function runAndShow(focusResult: boolean): void {
    run();
    render(focusResult ? 'result' : null);
    if (plan !== null) host.announce(sentence());
  }
  function codeList(a: StartAnalysis | null): HTMLElement {
    const setting = a?.on ?? null;
    const lines = currentSource().replace(/\n+$/, '').split('\n');
    const order = captionIndex();
    // Ghost tag on the line that waits; an arrow on the line that sends the value.
    const waits = new Map<number, number[]>();
    const sends = new Map<number, number>();
    setting?.groups.forEach((g, gi) => {
      if (g.kind === 'control' || g.kind === 'mispredict') {
        waits.set(g.producerLine, [...(waits.get(g.producerLine) ?? []), gi + 1]);
        return;
      }
      waits.set(g.consumerLine, [...(waits.get(g.consumerLine) ?? []), gi + 1]);
      if (!sends.has(g.producerLine)) sends.set(g.producerLine, g.consumerLine);
    });
    return h('ol', { class: 'start-code', 'aria-labelledby': 'start-code-h' },
      ...lines.map((text, i) => {
        const tags = waits.get(i + 1) ?? [];
        const to = sends.get(i + 1);
        const isMoved = swapped && plan?.fix != null && i + 1 === plan.fix.line - 1;
        return h('li', { class: tags.length > 0 ? 'is-ghost' : to !== undefined ? 'is-source' : null },
          h('code', {}, text),
          h('span', { class: 'start-cap' }, sT(`cap.${(order[i] ?? i) + 1}` as 'cap.1')),
          tags.length === 0 && to === undefined && !isMoved ? null : h('span', { class: 'start-marks' },
            isMoved ? h('span', { class: 'start-tag start-moved' }, sT('moved')) : null,
            ...tags.map((n) => h('span', { class: 'start-tag' }, sT('ghostTag', { n }))),
            to === undefined ? null : h('span', { class: 'start-arrow', 'aria-hidden': 'true' }, `↓L${formatNumber(to)}`),
            to === undefined ? null : h('span', { class: 'visually-hidden' }, ` ${sT('cell.source', { c: formatNumber(to) })}`)));
      }));
  }
  /** Rooms 2 and 3: their own title and lead (there is no Run here), no stations card, then the room. */
  function renderRoom(id: PlayableRoom, focusTitle: boolean): void {
    clear(mount);
    const slot = h('div', { id: 'room-mount' });
    mount.append(
      h('section', { class: 'start-hero is-room', 'aria-labelledby': 'start-title' },
        h('h2', { id: 'start-title' }, sR('room.hero.title')), h('p', { class: 'start-lead' }, sR('room.hero.lead'))),
      slot);
    roomView = mountRoom(slot, id, {
      openFull: (source) => host.openFull(source),
      goRoom: (next) => { roomState = undefined; room = next; renderRoom(next, true); },
    }, roomState);
    roomState = undefined;
    if (focusTitle) document.getElementById('room-h')?.focus({ preventScroll: true });
  }
  function render(focus: 'result' | 'fix' | null): void {
    if (room !== 1) { renderRoom(room, false); return; }
    roomView = null;
    clear(mount);
    const a = shown();
    const codeCard = h('section', { class: 'start-card', 'aria-labelledby': 'start-code-h', id: 'start-example' },
      h('h2', { id: 'start-code-h' }, sT('codeHeading')),
      codeList(a),
      h('button', { type: 'button', id: 'start-run', class: ran ? 'start-run' : 'primary start-run', onclick: () => runAndShow(true) }, sT('run')));
    // The code and the result sit side by side on a wide screen and one under the other on a narrow one.
    const work = h('div', { class: ran ? 'start-work is-ran' : 'start-work', id: 'start-work' }, codeCard);
    mount.append(
      h('section', { class: 'start-hero', 'aria-labelledby': 'start-title' },
        h('h2', { id: 'start-title' }, sT('title')), h('p', { class: 'start-lead' }, sT('lead'))),
      stations(original),
      work);
    if (ran) {
      const section = h('section', { class: 'start-card start-result', id: 'start-result', 'aria-labelledby': 'start-result-h', tabindex: '-1' },
        h('h2', { id: 'start-result-h' }, sT('resultHeading')));
      if (plan === null || a === null) {
        section.append(h('p', { role: 'alert' }, sT('error', { why: failure ?? '' })));
      } else {
        const first = a.on.groups[0];
        const lines = currentSource().replace(/\n+$/, '').split('\n');
        section.append(
          h('p', { class: 'start-sentence' }, swapped && fixSentences() !== null ? fixSentences()![0] : sentence()),
          ...(swapped && fixSentences() !== null ? [h('p', { class: 'start-wait' }, fixSentences()![1])]
            : first !== undefined ? [h('p', { class: 'start-wait' }, waitSentence(first))] : []),
          h('h3', { id: 'start-tl-h' }, sT('timelineHeading')),
          timeline(a, a.on, lines, swapped && plan.fix !== null ? plan.fix.line - 1 : null),
          h('div', { class: 'start-try' },
            h('div', { class: 'start-actions' },
              swapped ? h('button', { type: 'button', id: 'start-next', class: 'start-next start-fix', onclick: () => { room = 2; renderRoom(2, true); } }, sR('room.next.2')) : null,
              plan.fix === null ? null : h('button', { type: 'button', id: 'start-fix', class: swapped ? 'start-fix' : 'primary start-fix', onclick: () => { swapped = !swapped; render('fix'); host.announce(sentence()); } },
                swapped ? sT('fix.back') : sT('fix.move', { l: formatNumber(plan.fix.line) })),
              h('button', { type: 'button', id: 'start-open', class: 'start-open', onclick: () => host.openFull(currentSource()) }, sT('open'))),
            h('p', { class: 'start-note' }, sT('openNote'))));
      }
      work.append(section);
    }
    scrollToFirstGhost();
    if (focus === 'result') {
      const result = document.getElementById('start-result');
      if (window.matchMedia?.(SIDE_BY_SIDE).matches === true) {
        // Side by side: focus the result without letting the browser scroll to it (that would push the code off
        // the screen), then put the code and the result at the top together. Instant, never smooth (accessibility.md).
        result?.focus({ preventScroll: true });
        work.scrollIntoView?.({ block: 'start', behavior: 'instant' });
      } else {
        // One column: the browser scrolls the focused result into view.
        result?.focus({ preventScroll: false });
      }
    } else if (focus === 'fix') {
      document.getElementById('start-fix')?.focus({ preventScroll: true });
      // Keep the new result sentence on screen: the page may have been scrolled to the button.
      mount.querySelector('.start-result .start-sentence')?.scrollIntoView?.({ block: 'nearest', behavior: 'instant' });
    }
  }
  /**
   * On a narrow screen the cell to look at can sit to the right of the visible ticks. Scroll the timeline region (not
   * the page) so it shows next to the sticky instruction column, with one tick before it for context. The cell is the
   * first ghost, or after the move the first cell of the moved line. An instant jump, never smooth scrolling
   * (accessibility.md, reduced motion).
   */
  function scrollToFirstGhost(): void {
    const region = mount.querySelector<HTMLElement>('.start-scroll');
    const table = region?.querySelector<HTMLElement>('table');
    const movedRow = swapped ? region?.querySelector<HTMLElement>('th.is-moved-row')?.parentElement : null;
    const cell = movedRow != null ? movedRow.querySelector<HTMLElement>('td[class*="stage-"], td.is-held') : region?.querySelector<HTMLElement>('td.stage-stall, td.stage-flush');
    const label = region?.querySelector<HTMLElement>('tbody th[scope="row"]');
    if (region == null || table == null || cell == null || label == null) return;
    const left = cell.getBoundingClientRect().left - table.getBoundingClientRect().left;
    const width = cell.getBoundingClientRect().width;
    if (left + width <= region.clientWidth) return; // already in view
    region.scrollLeft = Math.max(0, left - width - label.getBoundingClientRect().width);
  }
  render(null);
  return {
    refresh: () => {
      roomState = roomView?.snapshot();
      render(null);
    },
    destroy: () => clear(mount),
    run(focusResult) {
      // The tour's Run setup also brings the start view back from a room it showed.
      if (room !== 1) { room = 1; roomView = null; roomState = undefined; }
      runAndShow(focusResult);
    },
    showRoom(next) {
      roomState = undefined;
      room = next;
      render(null);
    },
    // Room 1 keeps the v8 shape { ran, swapped }; the other rooms add where the player is.
    snapshot: () => ({ ran, swapped, ...(room === 1 || roomView === null ? {} : { room, roomState: roomView.snapshot() }) }),
    restore(state) {
      const wanted = state.room ?? 1;
      if (wanted !== 1) {
        room = wanted;
        roomState = state.roomState;
        render(null);
        return;
      }
      room = 1;
      if (state.ran && plan === null) run();
      ran = state.ran;
      swapped = state.swapped === true && plan?.fix != null;
      render(null);
    },
  };
}
