// Branch predictor controls and table view (v4 R5.1, R5.4). design.md section 6.
// The table shows the entries the run used, with their state at the viewed cycle (time travel), the
// branch lines that map to them, and how often each one was wrong so far.
import { ENTRY_CHOICES, predictsTaken, tableAt, type Prediction, type PredictorConfig, type PredictorKind } from '../core/pipeline';
import { h } from './dom';
import { t, formatPercent } from './i18n';
import { uiT } from './i18n/uiCopy';

export const MAX_ENTRIES_SHOWN = 64;
export function stateText(kind: PredictorKind, state: number): string {
  if (kind === '1bit') return t(state === 1 ? 'pred.state.t' : 'pred.state.nt');
  return t(['pred.state.snt', 'pred.state.wnt', 'pred.state.wt', 'pred.state.st'][state] ?? 'pred.state.nt');
}
export function createPredictorControls(mount: HTMLElement, change: (c: PredictorConfig) => void): { render(c: PredictorConfig): void } {
  let current: PredictorConfig = { kind: 'none', entries: 16 };
  const kind = h('select', { id: 'predictor-select', 'aria-describedby': 'predictor-help' },
    ...(['none', '1bit', '2bit'] as const).map((k) => h('option', { value: k }, t(`pred.${k}`))));
  const entries = h('select', { id: 'predictor-entries' }, ...ENTRY_CHOICES.map((n) => h('option', { value: String(n) }, String(n))));
  kind.addEventListener('change', () => change({ ...current, kind: kind.value as PredictorKind }));
  entries.addEventListener('change', () => change({ ...current, entries: Number(entries.value) }));
  mount.append(
    h('span', { class: 'switch' }, h('label', { for: 'predictor-select' }, t('pred.label')), kind),
    h('span', { class: 'switch' }, h('label', { for: 'predictor-entries' }, t('pred.entries')), entries),
    h('span', { id: 'predictor-help', class: 'note' }, uiT('pred.help')));
  return {
    render(c) {
      current = c;
      kind.value = c.kind;
      entries.value = String(c.entries);
      entries.disabled = c.kind === 'none';
    },
  };
}
export interface PredictorView {
  config: PredictorConfig;
  predictions: readonly Prediction[] | null;
  /** Predictions made by the viewed cycle (all of them when live). */
  upTo: number;
  cycle: number | null;
}
export function createPredictorPanel(mount: HTMLElement): { render(v: PredictorView): void } {
  const summary = h('p', { id: 'predictor-summary' });
  const wrap = h('div', { class: 'scroll-x scroll-y predictor-table', tabindex: '0', role: 'region', 'aria-label': t('pred.tableLabel') });
  const note = t('pred.note');
  mount.append(
    h('details', { class: 'help-disclosure' },
      h('summary', { 'aria-label': `? ${note}` }, '?'),
      h('p', { class: 'note' }, note)),
    summary,
    wrap);
  return {
    render({ config, predictions, upTo, cycle }) {
      if (config.kind === 'none') {
        summary.textContent = t('pred.offSummary');
        wrap.replaceChildren();
        return;
      }
      if (predictions === null) {
        summary.textContent = t('cache.runFirst');
        wrap.replaceChildren();
        return;
      }
      const made = predictions.slice(0, upTo);
      const wrong = made.filter((p) => p.mispredicted).length;
      summary.textContent = t(cycle === null ? 'pred.summary' : 'pred.summaryAt', {
        n: made.length, wrong, rate: made.length === 0 ? '–' : formatPercent((made.length - wrong) / made.length, 1), cycle: cycle ?? 0,
      });
      const states = tableAt(predictions, upTo);
      const lines = new Map<number, Set<number>>();
      const misses = new Map<number, number>();
      for (const p of made) {
        lines.set(p.index, (lines.get(p.index) ?? new Set()).add(p.line));
        if (p.mispredicted) misses.set(p.index, (misses.get(p.index) ?? 0) + 1);
      }
      const used = [...states.keys()].sort((a, b) => a - b);
      if (used.length === 0) {
        wrap.replaceChildren(h('p', { class: 'note' }, t('pred.noBranches')));
        return;
      }
      wrap.replaceChildren(h('table', {},
        h('caption', { class: 'visually-hidden' }, t('pred.caption', { entries: config.entries })),
        h('thead', {}, h('tr', {},
          h('th', { scope: 'col' }, t('pred.entry')), h('th', { scope: 'col' }, t('pred.state')),
          h('th', { scope: 'col' }, t('pred.next')), h('th', { scope: 'col' }, t('pred.lines')), h('th', { scope: 'col' }, t('pred.wrong')))),
        h('tbody', {}, ...used.slice(0, MAX_ENTRIES_SHOWN).map((i) => {
          const s = states.get(i)!;
          return h('tr', {},
            h('th', { scope: 'row' }, String(i)),
            h('td', {}, stateText(config.kind, s)),
            h('td', {}, t(predictsTaken(config.kind, s) ? 'g.predTaken' : 'g.predNotTaken')),
            h('td', {}, [...(lines.get(i) ?? [])].sort((a, b) => a - b).join(', ')),
            h('td', {}, String(misses.get(i) ?? 0)));
        }))));
      if (used.length > MAX_ENTRIES_SHOWN) wrap.append(h('p', { class: 'note' }, t('pred.more', { n: MAX_ENTRIES_SHOWN, total: used.length })));
    },
  };
}
