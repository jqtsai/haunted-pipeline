// Exorcism challenges panel (v2 R7). Level list with status, the active level's goal and hint,
// a "Check my solution" button, and overall progress ("2 of 5 exorcised").
// Progress lives in localStorage only (progress.ts).
import type { Challenge } from '../examples/challenges';
import { evaluateChallenge, type ChallengeResult } from './challengeCheck';
import { h } from './dom';
import { t, tn } from './i18n';
import { uiT } from './i18n/uiCopy';
import { loadProgress, recordPass, type Progress, type StorageLike } from './progress';

export interface ChallengesDeps {
  levels: readonly Challenge[];
  storage: StorageLike | null;
  /** Current editor text. */
  getSource(): string;
  /** Puts a level's program in the editor. */
  loadLevel(level: Challenge): void;
}

const title = (level: Challenge): string => t(`challenge.${level.id}.title`);
export function createChallengesPanel(mount: HTMLElement, deps: ChallengesDeps): void {
  const ids = deps.levels.map((l) => l.id);
  let progress: Progress = loadProgress(deps.storage, ids);
  let active: Challenge | null = null;
  let result: ChallengeResult | null = null;

  const summary = h('p', { class: 'challenge-progress' });
  const list = h('ol', { class: 'challenge-list', 'aria-label': t('ch.levels') });
  const detail = h('div', { class: 'challenge-detail' });
  const outcome = h('p', { class: 'challenge-result', role: 'status' });
  mount.append(
    h('p', { class: 'note' }, uiT('ch.intro')),
    summary, list, detail, outcome);

  function check(): void {
    if (active === null) return;
    result = evaluateChallenge(active, deps.getSource());
    if (result.status === 'pass' && result.cycles !== null) progress = recordPass(deps.storage, progress, active.id, result.cycles);
    render();
  }

  function start(level: Challenge): void {
    active = level;
    result = null;
    deps.loadLevel(level);
    render();
  }

  function render(): void {
    summary.textContent = t('ch.progress', { done: progress.done.length, levels: tn('unit.level', deps.levels.length) });
    list.replaceChildren(...deps.levels.map((level) => {
      const done = progress.done.includes(level.id);
      const best = progress.best[level.id];
      return h('li', { class: level === active ? 'is-selected' : '' },
        h('span', { class: 'challenge-title' }, title(level)),
        h('span', { class: 'challenge-state' },
          done ? t('ch.done', { best: best ?? '?', target: level.targetCycles }) : t('ch.todo', { target: level.targetCycles })),
        h('button', { type: 'button', 'aria-label': t(level === active ? 'ch.reloadAria' : 'ch.loadAria', { title: title(level) }), onclick: () => start(level) },
          t(level === active ? 'ch.reload' : 'ch.load')));
    }));
    if (active === null) {
      detail.replaceChildren(h('p', { class: 'note' }, t('ch.pick')));
    } else {
      detail.replaceChildren(
        h('h3', { id: 'h-challenge-active' }, title(active)),
        h('p', {}, t(`challenge.${active.id}.goal`)),
        h('p', { class: 'note' }, t('ch.target', { output: active.expectedOutput, cycles: tn('unit.cycle', active.targetCycles) })),
        h('details', {}, h('summary', {}, t('ch.hint')), h('p', {}, t(`challenge.${active.id}.hint`))),
        h('button', { type: 'button', onclick: check }, t('ch.check')));
    }
    outcome.textContent = result === null ? '' : result.message;
    outcome.dataset['tone'] = result === null ? '' : result.status === 'pass' ? 'ok' : 'error';
  }

  render();
}
