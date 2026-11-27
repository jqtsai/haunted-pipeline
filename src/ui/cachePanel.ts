// Haunted Cache panel (v4 R4). Settings, statistics, one ghost per group of misses with the reason, the
// sets and ways at the viewed cycle (time travel), and two cache challenge levels.
// design.md section 5: the cache is an overlay; it never changes the pipeline's cycle counts, and the
// panel says so. Nothing is simulated while the cache is off (R4.7).
import {
  BLOCK_CHOICES, SIZE_CHOICES, WAY_CHOICES, groupMisses, setCount, validateCache,
  type CacheConfig, type CacheResult, type CacheStats, type Line, type MissReason,
} from '../core/cache';
import type { CacheChallenge } from '../examples/cacheChallenges';
import { evaluateCacheChallenge } from './cacheChallengeCheck';
import { h } from './dom';
import { hex32 } from './format';
import { ghostSprite } from './ghosts';
import { t, formatDecimal, formatPercent } from './i18n';
import { uiT } from './i18n/uiCopy';

/** At most this many sets are drawn (a 4 KB direct-mapped cache with 4-byte blocks has 1,024). */
export const MAX_SETS_SHOWN = 64;
/** At most this many miss groups are listed. */
export const MAX_GROUPS_SHOWN = 40;

export interface CacheView {
  enabled: boolean;
  config: CacheConfig;
  result: CacheResult | null;
  /** Contents and statistics at the viewed cycle, or null for the end of the run. */
  at: { sets: Line[][]; stats: CacheStats; events: number } | null;
  /** The cycle being viewed (for the caption), or null when live. */
  cycle: number | null;
}
export interface CacheActions {
  setEnabled(on: boolean): void;
  setConfig(c: CacheConfig): void;
  loadLevel(level: CacheChallenge): void;
  getSource(): string;
  announce(message: string): void;
}
const pct = (x: number): string => formatPercent(x, 1);
export const reasonText = (r: MissReason): string => t(`cache.reason.${r}`);

export function createCachePanel(mount: HTMLElement, levels: readonly CacheChallenge[], actions: CacheActions): { render(view: CacheView): void } {
  let config: CacheConfig | null = null;
  const enable = h('input', { type: 'checkbox', id: 'cache-enable', 'aria-describedby': 'cache-note' });
  enable.addEventListener('change', () => actions.setEnabled(enable.checked));
  const select = (id: string, label: string, options: [string, string][], onChange: (v: string) => void) => {
    const el = h('select', { id }, ...options.map(([v, text]) => h('option', { value: v }, text)));
    el.addEventListener('change', () => onChange(el.value));
    return { el, row: h('span', { class: 'switch' }, h('label', { for: id }, label), el) };
  };
  const number = (id: string, label: string, max: number, onChange: (v: number) => void) => {
    const el = h('input', { type: 'number', id, min: 0, max, step: 1, inputmode: 'numeric', class: 'cache-number' });
    el.addEventListener('change', () => {
      const v = Number(el.value);
      if (Number.isInteger(v) && v >= 0 && v <= max) onChange(v);
    });
    return { el, row: h('span', { class: 'switch' }, h('label', { for: id }, label), el) };
  };
  const change = (patch: Partial<CacheConfig>): void => {
    if (config === null) return;
    const next = { ...config, ...patch };
    if (validateCache(next) === null) actions.setConfig(next);
    else {
      message.textContent = t('cache.invalid');
      render(last!);
    }
  };
  const ways = select('cache-ways', t('cache.ways'), WAY_CHOICES.map((w) => [String(w), t(w === 1 ? 'cache.direct' : 'cache.nway', { n: w })]), (v) => change({ ways: Number(v) as 1 | 2 | 4 }));
  const size = select('cache-size', t('cache.size'), SIZE_CHOICES.map((s) => [String(s), t('cache.bytes', { n: s })]), (v) => change({ sizeBytes: Number(v) }));
  const block = select('cache-block', t('cache.block'), BLOCK_CHOICES.map((b) => [String(b), t('cache.bytes', { n: b })]), (v) => change({ blockBytes: Number(v) }));
  const policy = select('cache-policy', t('cache.policy'), [['write-back', t('cache.writeBack')], ['write-through', t('cache.writeThrough')]], (v) => change({ policy: v === 'write-through' ? 'write-through' : 'write-back' }));
  const hit = number('cache-hit', t('cache.hitTime'), 1000, (v) => change({ hitTime: v }));
  const penalty = number('cache-penalty', t('cache.penalty'), 10000, (v) => change({ missPenalty: v }));
  const message = h('p', { class: 'form-message', 'aria-live': 'polite' });
  const settings = h('fieldset', { class: 'cache-settings' },
    h('legend', {}, t('cache.settings')),
    h('div', { class: 'button-row' }, ways.row, size.row, block.row, policy.row, hit.row, penalty.row),
    message);
  const stats = h('dl', { class: 'cache-stats' });
  const caption = h('p', { class: 'note', id: 'cache-at' });
  const misses = h('ol', { class: 'ghost-list cache-misses', 'aria-label': t('cache.missesLabel') });
  const setsWrap = h('div', { class: 'scroll-x scroll-y cache-sets', tabindex: '0', role: 'region', 'aria-label': t('cache.setsLabel') });
  const body = h('div', { class: 'cache-body' },
    settings,
    h('h3', { id: 'h-cache-stats' }, t('cache.statsTitle')), stats,
    h('h3', { id: 'h-cache-misses' }, t('cache.missesTitle')), misses,
    h('h3', { id: 'h-cache-sets' }, t('cache.setsTitle')), caption, setsWrap);
  // Cache challenges
  const levelList = h('ol', { class: 'challenge-list', 'aria-label': t('cc.levels') });
  const levelResult = h('p', { class: 'challenge-result', role: 'status' });
  let active: CacheChallenge | null = null;
  const levelDetail = h('div', { class: 'challenge-detail' });
  mount.append(
    h('p', { class: 'note', id: 'cache-note' }, uiT('cache.note')),
    h('span', { class: 'switch' }, enable, h('label', { for: 'cache-enable' }, t('cache.enable'))),
    body,
    h('h3', { id: 'h-cache-challenges' }, t('cc.title')),
    h('p', { class: 'note' }, uiT('cc.intro')),
    levelList, levelDetail, levelResult);
  function renderLevels(): void {
    levelList.replaceChildren(...levels.map((level) => h('li', { class: level === active ? 'is-selected' : '' },
      h('span', { class: 'challenge-title' }, t(`cc.${level.id}.title`)),
      h('span', { class: 'challenge-state' }, t('cc.target', { misses: level.targetMisses })),
      h('button', {
        type: 'button',
        'aria-label': t('ch.loadAria', { title: t(`cc.${level.id}.title`) }),
        onclick: () => {
          active = level;
          levelResult.textContent = '';
          actions.loadLevel(level);
          renderLevels();
        },
      }, t('ch.load')))));
    levelDetail.replaceChildren(...(active === null ? [h('p', { class: 'note' }, t('ch.pick'))] : [
      h('h4', { id: 'h-cache-level' }, t(`cc.${active.id}.title`)),
      h('p', {}, t(`cc.${active.id}.goal`)),
      h('p', { class: 'note' }, t('cc.config', { ways: active.cache.ways, size: active.cache.sizeBytes, block: active.cache.blockBytes })),
      h('details', {}, h('summary', {}, t('ch.hint')), h('p', {}, t(`cc.${active.id}.hint`))),
      h('button', {
        type: 'button',
        onclick: () => {
          if (active === null) return;
          const r = evaluateCacheChallenge(active, actions.getSource());
          levelResult.textContent = r.message;
          levelResult.dataset['tone'] = r.status === 'pass' ? 'ok' : 'error';
          actions.announce(r.message);
        },
      }, t('ch.check'))]));
  }
  renderLevels();
  let last: CacheView | null = null;
  function render(v: CacheView): void {
    last = v;
    config = v.config;
    enable.checked = v.enabled;
    body.hidden = !v.enabled;
    ways.el.value = String(v.config.ways);
    size.el.value = String(v.config.sizeBytes);
    block.el.value = String(v.config.blockBytes);
    policy.el.value = v.config.policy;
    if (document.activeElement !== hit.el) hit.el.value = String(v.config.hitTime);
    if (document.activeElement !== penalty.el) penalty.el.value = String(v.config.missPenalty);
    if (!v.enabled) return;
    const s = v.at?.stats ?? v.result?.stats ?? null;
    const rows: [string, string][] = s === null ? [[t('cache.accesses'), '–']] : [
      [t('cache.accesses'), String(s.accesses)],
      [t('cache.hits'), String(s.hits)],
      [t('cache.misses'), t('cache.missSplit', { n: s.misses, compulsory: s.compulsory, capacity: s.capacity, conflict: s.conflict })],
      [t('cache.hitRate'), s.accesses === 0 ? '–' : pct(s.hitRate)],
      [t('cache.amat'), t('cache.amatValue', { amat: formatDecimal(s.amat, 2), hit: v.config.hitTime, rate: s.accesses === 0 ? '0' : formatDecimal(1 - s.hitRate, 3), penalty: v.config.missPenalty })],
      [t('cache.memWrites'), String(s.memoryWrites)],
    ];
    stats.replaceChildren(...rows.flatMap(([k, val]) => [h('dt', {}, k), h('dd', {}, val)]));
    const events = v.result === null ? [] : v.result.events.slice(0, v.at?.events ?? v.result.events.length);
    const groups = groupMisses(events);
    misses.replaceChildren(...(v.result === null ? [h('li', {}, t('cache.runFirst'))] : groups.length === 0 ? [h('li', {}, t('cache.noMisses'))] : groups.slice(0, MAX_GROUPS_SHOWN).map((g) =>
      h('li', {},
        ghostSprite('miss'),
        h('span', { class: 'hazard-kind' }, 'MISS'),
        g.count > 1 ? h('span', { class: 'ghost-count' }, `x${g.count}`) : null,
        h('span', {}, t(`cache.ghost.${g.reason}`, { line: g.line, addr: hex32(g.first.addr), set: g.first.set, op: t(g.first.write ? 'cache.store' : 'cache.load') }))))));
    if (groups.length > MAX_GROUPS_SHOWN) misses.append(h('li', { class: 'note' }, t('cache.moreGroups', { n: groups.length - MAX_GROUPS_SHOWN })));
    const sets = v.at?.sets ?? v.result?.sets ?? null;
    caption.textContent = v.cycle === null ? t('cache.atEnd') : t('cache.atCycle', { n: v.cycle });
    if (sets === null) {
      setsWrap.replaceChildren(h('p', { class: 'note' }, t('cache.runFirst')));
      return;
    }
    const shown = sets.slice(0, MAX_SETS_SHOWN);
    const wb = v.config.policy === 'write-back';
    setsWrap.replaceChildren(h('table', {},
      h('caption', { class: 'visually-hidden' }, t('cache.setsCaption', { sets: setCount(v.config), ways: v.config.ways })),
      h('thead', {}, h('tr', {}, h('th', { scope: 'col' }, t('cache.set')), ...Array.from({ length: v.config.ways }, (_, w) => h('th', { scope: 'col' }, t('cache.way', { n: w }))))),
      h('tbody', {}, ...shown.map((lines, i) => h('tr', {},
        h('th', { scope: 'row' }, String(i)),
        ...lines.map((l) => h('td', { class: 'mono' }, l.valid ? `${t('cache.tag')} 0x${l.tag.toString(16)}${wb && l.dirty ? ` ${t('cache.dirty')}` : ''}` : t('cache.empty'))))))));
    if (sets.length > MAX_SETS_SHOWN) setsWrap.append(h('p', { class: 'note' }, t('cache.moreSets', { n: MAX_SETS_SHOWN, total: sets.length })));
  }
  return { render };
}
