// Hazard list (R9.7, R11.9): every ghost's sentence as visible text, no hovering needed.
// v2 R2: identical ghosts are grouped into one entry with a count ("x9"); previous and next
// buttons walk through the individual instances (and move the timeline to the right page).
import type { Hazard, PipelineResult } from '../core/pipeline';
import { h } from './dom';
import { t, tn } from './i18n';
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
  /** v4 R1.3: when viewing an earlier cycle, the indices of the ghosts that have appeared. */
  visible?: ReadonlySet<number> | null;
}

export function createHazardList(mount: HTMLElement, select: (index: number) => void): { render(view: HazardListView): void } {
  const summary = h('p', {});
  const list = h('ol', { class: 'hazard-list', 'aria-labelledby': 'h-hazards' });
  mount.append(summary, list);
  return {
    render({ result, selected, forwarding, sentence, hint, visible = null }) {
      if (result === null || result.instructions === 0) {
        summary.textContent = t('hl.empty');
        list.replaceChildren();
        return;
      }
      const setting = t(forwarding ? 'hl.withOn' : 'hl.withOff');
      if (result.hazards.length === 0) {
        summary.textContent = t('hl.none', { setting });
        list.replaceChildren();
        return;
      }
      // Groups are formed over every ghost, then trimmed to the ones visible at the viewed cycle.
      const groups = groupHazards(result.hazards)
        .map((g) => (visible === null ? g : { ...g, indices: g.indices.filter((i) => visible.has(i)) }))
        .filter((g) => g.indices.length > 0)
        .map((g) => ({ ...g, first: result.hazards[g.indices[0]!]! }));
      const shown = visible === null ? result.hazards.length : visible.size;
      const ghosts = tn('unit.ghost', shown);
      summary.textContent = groups.length < shown
        ? t('hl.totalGrouped', { ghosts, setting, groups: tn('unit.group', groups.length) })
        : t('hl.total', { ghosts, setting });
      const hiddenCount = result.hazards.length - shown;
      if (hiddenCount > 0) summary.textContent += ` ${t('tt.hidden', { n: hiddenCount })}`;
      list.replaceChildren(...groups.map((g) => {
        const pos = selected === null ? -1 : g.indices.indexOf(selected);
        const isSelected = pos >= 0;
        const count = g.indices.length;
        const tip = hint?.(g) ?? null;
        const nav = (label: 'hl.prev' | 'hl.next', glyph: string, to: number) => h('button', {
          type: 'button',
          class: 'link ghost-nav',
          'aria-label': t(label, { to: to + 1, count }),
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
              nav('hl.prev', '◀', (Math.max(pos, 0) + count - 1) % count),
              h('span', { class: 'note' }, t('hl.pos', { pos: isSelected ? pos + 1 : '–', count })),
              nav('hl.next', '▶', isSelected ? (pos + 1) % count : 0))
            : null,
          tip === null ? null : h('p', { class: 'coach-hint' }, tip));
      }));
    },
  };
}
