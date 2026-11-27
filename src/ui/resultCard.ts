// Result strip (v6 R1.4 to R1.6; v7 polish item 1): one short block under Run.
// Its counts use the same five hazard kinds as the grouped ghost list: RAW, LOAD, BRANCH,
// FLUSH and MISPREDICT. The card is not a live region; app.ts announces the same sentence
// through the existing role="status" region.
import type { Hazard, HazardKind } from '../core/pipeline';
import { h } from './dom';
import { formatNumber, t, tn } from './i18n';
import { uiT, type UiCopyKey } from './i18n/uiCopy';

export interface GhostCounts {
  total: number;
  raw: number;
  loadUse: number;
  branchStall: number;
  flush: number;
  mispredict: number;
}

const FIELD_OF: Readonly<Record<HazardKind, Exclude<keyof GhostCounts, 'total'>>> = {
  raw: 'raw',
  'load-use': 'loadUse',
  'branch-data': 'branchStall',
  control: 'flush',
  mispredict: 'mispredict',
};

/** V6-4: counts use the same kind partition as the ghost list; all kind counts sum to total. */
export function summarizeGhosts(hazards: readonly Pick<Hazard, 'kind'>[]): GhostCounts {
  const counts: GhostCounts = { total: hazards.length, raw: 0, loadUse: 0, branchStall: 0, flush: 0, mispredict: 0 };
  for (const hz of hazards) counts[FIELD_OF[hz.kind]]++;
  return counts;
}

const PARTS: readonly [Exclude<keyof GhostCounts, 'total'>, UiCopyKey][] = [
  ['raw', 'card.kind.raw'],
  ['loadUse', 'card.kind.loadUse'],
  ['branchStall', 'card.kind.branchStall'],
  ['flush', 'card.kind.flush'],
  ['mispredict', 'card.kind.mispredict'],
];

/** "19 ghosts: 10 branch stalls, 9 flushes." Zero kinds are omitted. */
export function ghostSummaryText(c: GhostCounts): string {
  const parts = PARTS.filter(([field]) => c[field] > 0)
    .map(([field, key]) => uiT(key, { n: formatNumber(c[field]) }));
  return uiT('card.summary', { ghosts: tn('unit.ghost', c.total), parts: parts.join(t('card.join')) });
}

export type CardView =
  | { kind: 'before' }
  | { kind: 'running' }
  | { kind: 'paused' }
  | { kind: 'waiting' }
  | { kind: 'asm-error'; line: number }
  | { kind: 'run-error' }
  | { kind: 'done'; counts: GhostCounts; forwarding: boolean };

export function cardText(v: CardView): string {
  switch (v.kind) {
    case 'before': return uiT('card.before');
    case 'running': return uiT('card.running');
    case 'paused': return uiT('card.paused');
    case 'waiting': return uiT('card.waiting');
    case 'asm-error': return uiT('card.asmError', { line: v.line });
    case 'run-error': return uiT('card.runError');
    case 'done': return v.counts.total > 0 ? ghostSummaryText(v.counts) : uiT(v.forwarding ? 'card.noneOn' : 'card.noneOff');
  }
}

export interface ResultCard {
  render(v: CardView): void;
}

export function createResultCard(mount: HTMLElement, seeWhy: () => void): ResultCard {
  const text = h('p', { class: 'card-text' });
  const button = h('button', { type: 'button', class: 'card-button', onclick: seeWhy }, t('card.seeWhy'));
  button.hidden = true;
  mount.classList.add('result-card');
  mount.append(text, button);
  return {
    render(v) {
      text.textContent = cardText(v);
      mount.dataset['state'] = v.kind;
      button.hidden = !(v.kind === 'done' && v.counts.total > 0);
    },
  };
}
