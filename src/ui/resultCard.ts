// Result card (v6 R1.4 to R1.6): one short block right under the Run button that says what the run found.
// "19 ghosts appeared: 10 branch, 9 data." plus a "See why" button that moves to the ghost list.
// The count helpers are pure (design.md section 3). The card is not a live region: app.ts announces the
// same sentence through the existing role="status" region when a run ends.
import type { Hazard, HazardKind } from '../core/pipeline';
import { h } from './dom';
import { formatNumber, t, tn } from './i18n';
import { uiT } from './i18n/uiCopy';
export interface GhostCounts {
  total: number;
  data: number;
  branch: number;
}
/** Kinds that are a data dependency between two instructions; every other kind is control flow (BRANCH, FLUSH, MISPREDICT). */
const DATA_KINDS: ReadonlySet<HazardKind> = new Set<HazardKind>(['raw', 'load-use']);
/** v6 R1.4, property V6-4: the kind counts add up to the total, whatever the order. */
export function summarizeGhosts(hazards: readonly Pick<Hazard, 'kind'>[]): GhostCounts {
  let data = 0;
  for (const hz of hazards) if (DATA_KINDS.has(hz.kind)) data++;
  return { total: hazards.length, data, branch: hazards.length - data };
}
/** "19 ghosts appeared: 10 branch, 9 data." The kinds with a count of zero are left out. */
export function ghostSummaryText(c: GhostCounts): string {
  const parts: string[] = [];
  if (c.branch > 0) parts.push(t('card.kind.branch', { n: formatNumber(c.branch) }));
  if (c.data > 0) parts.push(t('card.kind.data', { n: formatNumber(c.data) }));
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
