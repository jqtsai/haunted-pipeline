// Hazard list (R9.7, R11.9): every ghost's sentence as visible text, no hovering needed.
// v2 R2: identical ghosts are grouped into one entry with a count ("x9"); previous and next
// buttons walk through the individual instances (and move the timeline to the right page).
import type { Hazard, PipelineResult } from '../core/pipeline';
import { h, plural } from './dom';
import { ghostSprite } from './ghosts';
import { KIND_BADGE } from './ghostText';
import { groupHazards, type HazardGroup } from './hazardGroups';
import type { PageWindow } from './timelinePage';

export interface HazardListView {
  result: PipelineResult | null;
  window: PageWindow | null;
  selected: number | null;
  forwarding: boolean;
  sentence: (h: Hazard) => string;
  /** One-sentence exorcism hint for a group, or null. */
  hint?: (group: HazardGroup) => string | null;
}

export function createHazardList(mount: HTMLElement, select: (index: number) => void): { render(view: HazardListView): void } {
  const summary = h('p', {});
  const list = h('ol', { class: 'hazard-list', 'aria-labelledby': 'h-hazards' });
  mount.append(summary, list);
  return {
    render({ result, selected, forwarding, sentence, hint }) {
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
      const groups = groupHazards(result.hazards);
      summary.textContent = `${plural(result.hazards.length, 'ghost')} in total ${setting}` +
        (groups.length < result.hazards.length ? `, in ${plural(groups.length, 'group')} of identical ghosts.` : '.');
      list.replaceChildren(...groups.map((g) => {
        const pos = selected === null ? -1 : g.indices.indexOf(selected);
        const isSelected = pos >= 0;
        const count = g.indices.length;
        const tip = hint?.(g) ?? null;
        const nav = (label: string, glyph: string, to: number) => h('button', {
          type: 'button',
          class: 'link ghost-nav',
          'aria-label': `${label} ghost, ${to + 1} of ${count}`,
          onclick: () => select(g.indices[to]!),
        }, glyph);
        return h('li', { class: isSelected ? 'is-selected' : '' },
          ghostSprite(g.first.kind),
          h('span', { class: 'hazard-kind' }, KIND_BADGE[g.first.kind]),
          count > 1 ? h('span', { class: 'ghost-count' }, `x${count}`) : null,
          h('button', {
            type: 'button',
            class: 'link',
            'aria-pressed': String(isSelected),
            onclick: () => select(isSelected ? selected! : g.indices[0]!),
          }, sentence(g.first)),
          count > 1
            ? h('span', { class: 'ghost-nav-group' },
              nav('Previous', '◀', (Math.max(pos, 0) + count - 1) % count),
              h('span', { class: 'note' }, ` ${isSelected ? pos + 1 : '–'} of ${count} `),
              nav('Next', '▶', isSelected ? (pos + 1) % count : 0))
            : null,
          tip === null ? null : h('p', { class: 'coach-hint' }, tip));
      }));
    },
  };
}
