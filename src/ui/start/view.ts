// Start view (v8): a short page in front of the full simulator. One example, one Run button, then the result
// in plain words with the biggest ghosts, a small timeline of the first loop pass and one "Try this" switch.
// Every number comes from analysis.ts (the real simulator). Accessibility rules: native elements, a table with a caption
// and scoped headers, visible text for every ghost cue, no colour-only meaning, focus moves to the result after Run.
import { registerName } from '../../core/isa';
import { h, clear } from '../dom';
import { disassemble, labelsByAddress, pseudoMnemonic } from '../format';
import { formatNumber, pluralCategory, t, tn } from '../i18n';
import { ghostSprite } from '../ghosts';
import { analyze, type GhostGroup, type Setting, type StartAnalysis } from './analysis';
import { sT } from './copy';
const STAGES = ['IF', 'ID', 'EX', 'MEM', 'WB'] as const;
export interface StartHost {
  source: string;
  /** Called with the program when the student opens the full simulator. */
  openFull(source: string): void;
  announce(message: string): void;
}
export interface StartState {
  ran: boolean;
  forwardingOff: boolean;
}
export interface StartView {
  /** Draws the page again (a language change). Keeps what has been run. */
  refresh(): void;
  destroy(): void;
  /** Runs the program. `focusResult` moves focus to the result, as the Run button does; the tour keeps its own focus. */
  run(focusResult: boolean): void;
  /** Shows the run with forwarding off or on, running first if needed (the tour's setups). */
  setForwardingOff(off: boolean): void;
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
  return sT(pluralCategory(g.count) === 'one' ? 'g.times.one' : 'g.times.other', { n: formatNumber(g.count), lost: tn('unit.cycle', g.lost) });
}
export function resultSentence(a: StartAnalysis, s: Setting): string {
  return sT('result', { loops: formatNumber(a.loops), cycles: tn('unit.cycle', s.cycles), ghosts: tn('unit.ghost', s.ghosts) });
}
export function compareSentence(on: Setting, off: Setting): string {
  return sT('compare', { g1: formatNumber(on.ghosts), g2: formatNumber(off.ghosts), c1: formatNumber(on.cycles), c2: formatNumber(off.cycles) });
}
function stageText(stage: string): string {
  return stage === 'stall' || stage === 'flush' ? t(`stage.${stage}`) : stage;
}
function timeline(a: StartAnalysis, s: Setting): HTMLElement {
  const labelAt = labelsByAddress(a.program.labels);
  const rows = s.result.rows.slice(a.pass.from, a.pass.to + 1);
  const first = Math.min(...rows.map((r) => r.cells[0]!.cycle));
  const last = Math.max(...rows.map((r) => r.cells[r.cells.length - 1]!.cycle));
  const cycles: number[] = [];
  for (let c = first; c <= last; c++) cycles.push(c);
  const head = h('tr', {}, h('th', { scope: 'col' }, t('tl.instruction')),
    ...cycles.map((c) => h('th', { scope: 'col', 'aria-label': t('tl.cycle', { n: c }) }, String(c))));
  const body = rows.map((row) => {
    const e = a.trace[row.seq]!;
    const pseudo = pseudoMnemonic(e.instr);
    const byCycle = new Map(row.cells.map((c) => [c.cycle, c.stage]));
    return h('tr', {},
      h('th', { scope: 'row' }, h('span', { class: 'mono' }, `L${e.line} `), disassemble(e.instr, labelAt),
        pseudo === null ? null : h('span', { class: 'pseudo-tag' }, t('tl.from', { pseudo }))),
      ...cycles.map((c) => {
        const stage = byCycle.get(c);
        if (stage === undefined) return h('td', {});
        const ghost = stage === 'stall' || stage === 'flush';
        return h('td', { class: `stage-${stage.toLowerCase()}` }, ghost ? ghostSprite(stage === 'stall' ? 'stall' : 'flush') : null, stageText(stage));
      }));
  });
  return h('div', { class: 'start-scroll table-wrap', role: 'region', tabindex: '0', 'aria-labelledby': 'start-tl-h' },
    h('table', { class: 'timeline start-timeline', style: `width: calc(var(--tl-instr) + ${cycles.length} * var(--tl-cycle))` }, h('caption', {}, sT('timelineNote')),
      h('colgroup', {}, h('col', { class: 'col-instr' }), ...cycles.map(() => h('col', { class: 'col-cycle' }))),
      h('thead', {}, head), h('tbody', {}, ...body)));
}
export function mountStartView(mount: HTMLElement, host: StartHost): StartView {
  const lines = host.source.replace(/\n+$/, '').split('\n');
  let analysis: StartAnalysis | null = null;
  let failure: string | null = null;
  let ran = false;
  let forwardingOff = false;
  const run = (): void => {
    const r = analyze(host.source);
    ran = true;
    forwardingOff = false;
    if (r.ok) { analysis = r.value; failure = null; } else { analysis = null; failure = r.message; }
  };
  function runAndShow(focusResult: boolean): void {
    run();
    render(focusResult ? 'result' : null);
    if (analysis !== null) host.announce(resultSentence(analysis, analysis.on));
  }
  function codeList(marks: Map<number, number[]>): HTMLElement {
    return h('ol', { class: 'start-code', 'aria-labelledby': 'start-code-h' },
      ...lines.map((text, i) => {
        const tags = marks.get(i + 1) ?? [];
        return h('li', { class: tags.length > 0 ? 'is-ghost' : null },
          h('code', {}, text),
          ...tags.map((n) => h('span', { class: 'start-tag' }, sT('ghostTag', { n }))));
      }));
  }
  function render(focus: 'result' | 'try' | null): void {
    clear(mount);
    const setting = analysis === null ? null : forwardingOff ? analysis.off : analysis.on;
    const marks = new Map<number, number[]>();
    setting?.groups.forEach((g, gi) => {
      for (const line of groupLines(g)) marks.set(line, [...(marks.get(line) ?? []), gi + 1]);
    });
    mount.append(
      h('section', { class: 'start-hero', 'aria-labelledby': 'start-title' },
        h('h2', { id: 'start-title' }, sT('title')), h('p', { class: 'start-lead' }, sT('lead'))),
      h('section', { class: 'start-card', 'aria-labelledby': 'start-steps-h', id: 'start-steps-card' },
        h('h2', { id: 'start-steps-h' }, sT('stepsHeading')),
        h('ol', { class: 'start-steps' }, ...STAGES.map((s) =>
          h('li', {}, h('strong', { class: 'mono' }, s), h('span', {}, sT(`stage.${s}`)))))),
      h('section', { class: 'start-card', 'aria-labelledby': 'start-code-h', id: 'start-example' },
        h('h2', { id: 'start-code-h' }, sT('codeHeading')),
        codeList(marks),
        h('button', { type: 'button', id: 'start-run', class: 'primary start-run', onclick: () => runAndShow(true) }, sT('run'))));
    if (ran) {
      const section = h('section', { class: 'start-card start-result', id: 'start-result', 'aria-labelledby': 'start-result-h', tabindex: '-1' },
        h('h2', { id: 'start-result-h' }, sT('resultHeading')));
      if (analysis === null || setting === null) {
        section.append(h('p', { role: 'alert' }, sT('error', { why: failure ?? '' })));
      } else {
        section.append(
          h('p', { class: 'start-sentence' }, resultSentence(analysis, setting)),
          h('h3', { id: 'start-groups-h' }, sT('groupsHeading')),
          h('ol', { class: 'start-groups' }, ...setting.groups.map((g, gi) =>
            h('li', {}, h('span', { class: 'start-tag' }, sT('ghostTag', { n: gi + 1 })), ' ', groupSentence(g), ' ',
              timesSentence(g)))),
          h('h3', { id: 'start-tl-h' }, sT('timelineHeading')),
          timeline(analysis, setting),
          h('div', { class: 'start-try' },
            h('button', { type: 'button', id: 'start-try', onclick: () => { forwardingOff = !forwardingOff; render('try'); host.announce(forwardingOff ? compareSentence(analysis!.on, analysis!.off) : resultSentence(analysis!, analysis!.on)); } },
              sT(forwardingOff ? 'tryOn' : 'tryOff')),
            forwardingOff ? h('p', { class: 'start-sentence' }, compareSentence(analysis.on, analysis.off)) : null,
            forwardingOff ? h('p', {}, sT('forwardingIs')) : null),
          h('button', { type: 'button', id: 'start-open', class: 'start-open', onclick: () => host.openFull(host.source) }, sT('open')));
      }
      mount.append(section);
    }
    scrollToFirstGhost();
    if (focus === 'result') document.getElementById('start-result')?.focus({ preventScroll: false });
    else if (focus === 'try') document.getElementById('start-try')?.focus();
  }
  /**
   * On a narrow screen the ghosts sit to the right of the visible cycles. Scroll the timeline region (not the
   * page) so the first ghost column shows next to the sticky instruction column, with one cycle before it
   * for context. An instant jump, never smooth scrolling (accessibility.md, reduced motion).
   */
  function scrollToFirstGhost(): void {
    const region = mount.querySelector<HTMLElement>('.start-scroll');
    const table = region?.querySelector<HTMLElement>('table');
    const cell = region?.querySelector<HTMLElement>('td.stage-stall, td.stage-flush');
    const label = region?.querySelector<HTMLElement>('tbody th[scope="row"]');
    if (region == null || table == null || cell == null || label == null) return;
    // Positions in table coordinates (offsetLeft is relative to <body> here, so measure with rects).
    const left = cell.getBoundingClientRect().left - table.getBoundingClientRect().left;
    const width = cell.getBoundingClientRect().width;
    if (left + width <= region.clientWidth) return; // already in view
    // The column before the ghost starts exactly at the sticky label's right edge.
    region.scrollLeft = Math.max(0, left - width - label.getBoundingClientRect().width);
  }
  render(null);
  return {
    refresh: () => render(null),
    destroy: () => clear(mount),
    run: runAndShow,
    setForwardingOff(off) {
      if (!ran) run();
      forwardingOff = off && analysis !== null;
      render(null);
    },
    snapshot: () => ({ ran, forwardingOff }),
    restore(state) {
      if (state.ran && analysis === null) run();
      ran = state.ran;
      forwardingOff = state.forwardingOff;
      render(null);
    },
  };
}
