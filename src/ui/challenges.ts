// Exorcism challenges panel (v2 R7). Level list with status, the active level's goal and hint,
// a "Check my solution" button, and overall progress ("2 of 5 exorcised").
// Progress lives in localStorage only (progress.ts).
import type { Challenge } from '../examples/challenges';
import { evaluateChallenge, type ChallengeResult } from './challengeCheck';
import { h, plural } from './dom';
import { loadProgress, recordPass, type Progress, type StorageLike } from './progress';

export interface ChallengesDeps {
  levels: readonly Challenge[];
  storage: StorageLike | null;
  /** Current editor text. */
  getSource(): string;
  /** Puts a level's program in the editor. */
  loadLevel(level: Challenge): void;
}

export function createChallengesPanel(mount: HTMLElement, deps: ChallengesDeps): void {
  const ids = deps.levels.map((l) => l.id);
  let progress: Progress = loadProgress(deps.storage, ids);
  let active: Challenge | null = null;
  let result: ChallengeResult | null = null;

  const summary = h('p', { class: 'challenge-progress' });
  const list = h('ol', { class: 'challenge-list', 'aria-label': 'Challenge levels' });
  const detail = h('div', { class: 'challenge-detail' });
  const outcome = h('p', { class: 'challenge-result', role: 'status' });
  mount.append(
    h('p', { class: 'note' }, 'Each level is a program with too many ghosts. Edit the code in the editor, then press Check. Cycles are counted with forwarding on and branches decided in ID.'),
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
    summary.textContent = `${progress.done.length} of ${plural(deps.levels.length, 'level')} exorcised.`;
    list.replaceChildren(...deps.levels.map((level) => {
      const done = progress.done.includes(level.id);
      const best = progress.best[level.id];
      return h('li', { class: level === active ? 'is-selected' : '' },
        h('span', { class: 'challenge-title' }, level.title),
        h('span', { class: 'challenge-state' },
          done ? `Exorcised (best ${best ?? '?'} cycles, target ${level.targetCycles})` : `Not yet (target ${level.targetCycles} cycles)`),
        h('button', { type: 'button', 'aria-label': `${level === active ? 'Reload' : 'Load'} ${level.title}`, onclick: () => start(level) },
          level === active ? 'Reload' : 'Load'));
    }));
    if (active === null) {
      detail.replaceChildren(h('p', { class: 'note' }, 'Pick a level to load its program into the editor.'));
    } else {
      detail.replaceChildren(
        h('h3', { id: 'h-challenge-active' }, active.title),
        h('p', {}, active.goal),
        h('p', { class: 'note' }, `Target: output "${active.expectedOutput}" in at most ${plural(active.targetCycles, 'cycle')}.`),
        h('details', {}, h('summary', {}, 'Hint'), h('p', {}, active.hint)),
        h('button', { type: 'button', class: 'primary', onclick: check }, 'Check my solution'));
    }
    outcome.textContent = result === null ? '' : result.message;
    outcome.dataset['tone'] = result === null ? '' : result.status === 'pass' ? 'ok' : 'error';
  }

  render();
}
