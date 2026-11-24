// Hazard list (R9.7, R11.9): every ghost's sentence as visible text, no hovering needed.
// Lists the hazards on the current timeline page and states the total for the whole run.

import type { Hazard, PipelineResult } from '../core/pipeline';
import { h, plural } from './dom';
import { ghostSprite } from './ghosts';
import { KIND_BADGE } from './ghostText';
import type { PageWindow } from './timelinePage';

export interface HazardListView {
  result: PipelineResult | null;
  window: PageWindow | null;
  selected: number | null;
  forwarding: boolean;
  sentence: (h: Hazard) => string;
}

export function createHazardList(mount: HTMLElement, select: (index: number) => void): { render(view: HazardListView): void } {
  const summary = h('p', {});
  const list = h('ol', { class: 'hazard-list', 'aria-labelledby': 'h-hazards' });
  mount.append(summary, list);

  return {
    render({ result, window, selected, forwarding, sentence }) {
      if (result === null || result.instructions === 0) {
        summary.textContent = 'Ghosts appear here when the pipeline stalls or flushes.';
        list.replaceChildren();
        return;
      }
      const setting = forwarding ? 'with forwarding on' : 'with forwarding off';
      if (result.hazards.length === 0) {
        summary.textContent = `No ghosts ${setting}: the pipeline never stalled or flushed.`;
        list.replaceChildren();
        return;
      }
      const onPage = result.hazards
        .map((hz, i) => [hz, i] as const)
        .filter(([hz]) => window === null || (hz.consumerSeq >= window.firstRow && hz.consumerSeq <= window.lastRow));
      summary.textContent = `${plural(result.hazards.length, 'ghost')} in total ${setting}` +
        (window !== null && window.pageCount > 1 ? `; ${onPage.length} on this page of the timeline.` : '.');
      list.replaceChildren(...onPage.map(([hz, i]) =>
        h('li', { class: i === selected ? 'is-selected' : '' },
          ghostSprite(hz.kind),
          h('span', { class: 'hazard-kind' }, KIND_BADGE[hz.kind]),
          h('button', { type: 'button', class: 'link', 'aria-pressed': String(i === selected), onclick: () => select(i) }, sentence(hz)))));
    },
  };
}
