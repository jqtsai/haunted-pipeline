// Rooms 2 and 3 (v10, .kiro/specs/haunted-pipeline-v10-rooms requirement 4, revised after the first review):
// a title, a score row of three text tiles, a state band, one fixed pair of "Move up" / "Move down" buttons and one list
// of lines. Each movable line is one native radio ("Select line 6"); the buttons act on the selected line, which stays
// selected as it moves. Nothing above the list changes height between states: the tiles and the band carry a hidden
// copy of their longest texts (found by evaluating every order) in the same grid cell. No timeline. Nothing moves by
// itself; progress is not stored.
import { clear, h } from '../dom';
import { formatNumber } from '../i18n';
import { ghostSprite, type GhostPose } from '../ghosts';
import { sT } from './copy';
import {
  captionOf, sR, stateSentence, stateWord, tileTexts, whyText, type RoomKey, type Tiles,
} from './roomsCopy';
import {
  allEvaluations, answerView, evaluate, goalOf, identityOrder, roomLines, swapNeighbours, type Evaluation, type RoomId, type RoomState,
} from './rooms';
export type PlayableRoom = Exclude<RoomId, 1>;
export interface RoomHost {
  /** Opens the full simulator with the program as it stands. */
  openFull(source: string): void;
  /** Goes to another room (the start of the next one). */
  goRoom(room: PlayableRoom): void;
}
export interface RoomSnapshot {
  room: PlayableRoom;
  order: number[];
  /** Earlier orders, newest last, for Undo. */
  history: number[][];
  /** The original number of the selected line, or null. */
  selected: number | null;
}
export interface RoomView {
  /** Draws everything again (a language change). Keeps the order, the history and the selection. */
  refresh(): void;
  destroy(): void;
  snapshot(): RoomSnapshot;
  restore(s: RoomSnapshot): void;
}
/** The pose of the 64 px ghost in the band, one per state. The word says the state as well. */
export const BAND_POSE: Readonly<Record<RoomState, GhostPose>> = { haunted: 'stall', possessed: 'possessed', clear: 'guide' };
const longest = (texts: readonly string[]): string => texts.reduce((a, b) => (b.length > a.length ? b : a), '');
const unique = (texts: readonly string[]): string[] => [...new Set(texts)];
export function mountRoom(mount: HTMLElement, id: PlayableRoom, host: RoomHost, initial?: RoomSnapshot): RoomView {
  const start = identityOrder(id);
  const lastLine = start.length;
  const baseTicks = evaluate(id, start).ticks;
  const goal = goalOf(id);
  const restored = initial !== undefined && initial.room === id;
  let order = restored ? [...initial.order] : [...start];
  let history: number[][] = restored ? initial.history.map((o) => [...o]) : [];
  let selected: number | null = restored ? initial.selected : null;
  let tiles: { ticks: HTMLElement; ghosts: HTMLElement; answer: HTMLElement };
  let band: HTMLElement;
  let list: HTMLElement;
  let actions: HTMLElement;
  let upBtn: HTMLButtonElement;
  let downBtn: HTMLButtonElement;
  /** The code of a line with its padding collapsed to single spaces: "main: li $t0, 6". */
  const shown = (text: string): string => text.trim().replace(/\s+/g, ' ');
  const atStart = (): boolean => order.every((o, i) => o === start[i]);
  const positionOf = (original: number | null): number => (original === null ? -1 : order.indexOf(original));
  /** The paragraphs under the state word. Before the first move room 3 says its warning only, room 2 says nothing. */
  function blockOf(e: Evaluation, fresh: boolean): HTMLElement[] {
    if (fresh) return id === 3 ? [h('p', { class: 'room-careful' }, sR('room.careful'))] : [];
    const out = [h('p', { class: 'room-sentence' }, stateSentence(e, baseTicks))];
    if (e.reason !== null) out.push(h('p', { class: 'room-why' }, whyText(e.reason)));
    return out;
  }
  function textColumn(e: Evaluation): HTMLElement {
    return h('div', { class: 'room-text' },
      h('p', { class: 'room-word' }, h('strong', {}, stateWord(e))),
      h('div', { class: 'room-blocks' }, h('div', { class: 'room-block' }, ...blockOf(e, atStart()))));
  }
  /** The hidden copy that keeps the band as tall as its tallest state: every kind of text it can show, in one grid cell. */
  function reserve(): HTMLElement {
    const all = allEvaluations(id);
    const fake = (state: RoomState): Pick<Evaluation, 'state'> => ({ state });
    const words = ['haunted', 'possessed', 'clear'].map((s) => stateWord(fake(s as RoomState)));
    const sentences = (state: RoomState): string[] => unique(all.filter((e) => e.state === state).map((e) => stateSentence(e, baseTicks)));
    const possessed = all.filter((e) => e.reason !== null);
    const byLength = unique(possessed.map((e) => whyText(e.reason!))).sort((a, b) => b.length - a.length);
    // The two longest, and the longest with the "other pairs" sentence (its plural form).
    const many = unique(possessed.filter((e) => e.reason!.others > 1).map((e) => whyText(e.reason!))).sort((a, b) => b.length - a.length)[0];
    const whys = unique([...byLength.slice(0, 2), ...(many === undefined ? [] : [many])]);
    // Same classes as the live paragraphs, so the hidden copy wraps exactly like the real text (the sentences are bold).
    type Para = [string, string];
    const blocks: Para[][] = [
      ...(id === 3 ? [[['room-careful', sR('room.careful')] as Para]] : []),
      ...sentences('haunted').map((s) => [['room-sentence', s] as Para]),
      ...sentences('clear').map((s) => [['room-sentence', s] as Para]),
      ...sentences('possessed').flatMap((s) => whys.map((w) => [['room-sentence', s], ['room-why', w]] as Para[])),
    ];
    return h('div', { class: 'room-band room-reserve', 'aria-hidden': 'true' },
      h('div', { class: 'room-ghost' }),
      h('div', { class: 'room-text' },
        h('p', { class: 'room-word' }, h('strong', {}, longest(words))),
        h('div', { class: 'room-blocks' }, ...blocks.map((b) => h('div', { class: 'room-block' }, ...b.map(([cls, t]) => h('p', { class: cls }, t)))))));
  }
  function tile(key: keyof Tiles, texts: readonly string[]): HTMLElement {
    return h('li', { class: 'room-tile', 'data-tile': key, 'data-reserve': longest(texts) }, h('span', { class: 'room-tile-text' }));
  }
  /** The longest text each tile can show, from every order. */
  function tileReserves(): Record<keyof Tiles, string[]> {
    const all = allEvaluations(id).map((e) => tileTexts(e, goal, answerView(id, e)));
    return { ticks: all.map((t) => t.ticks), ghosts: all.map((t) => t.ghosts), answer: all.map((t) => t.answer) };
  }
  function lineRow(e: Evaluation, i: number): HTMLElement {
    const line = i + 1;
    const original = order[i]!;
    const text = roomLines(id)[original - 1]!;
    const wait = e.waits.find((w) => w.line === line);
    const early = e.reason?.early === line;
    const late = e.reason?.late === line;
    const movable = line > 1 && line < lastLine;
    const radio = movable
      ? h('input', {
        type: 'radio', name: 'room-line', value: String(original), 'aria-label': sR('room.select', { n: formatNumber(line) }),
        checked: selected === original, onchange: () => { selected = original; syncControls(); },
      })
      : null;
    const row = h('li', {
      class: ['room-line', wait ? 'is-waiting' : '', early || late ? 'is-marked' : '', selected === original && movable ? 'is-selected' : ''].filter(Boolean).join(' '),
      'data-line': String(line), 'data-original': String(original),
    },
    h('span', { class: 'room-pick' }, radio),
    h('span', { class: 'room-no' }, formatNumber(line)),
    h('code', {}, shown(text)),
    h('span', { class: 'room-cap' }, captionOf(id, original, lastLine)),
    h('span', { class: 'room-marks' },
      wait === undefined ? null : h('span', { class: 'room-wait' }, ghostSprite('stall'), sR('room.waits', { n: formatNumber(wait.forLine) })),
      early || late ? h('span', { class: 'start-tag room-mark' }, ghostSprite('flush'), sR(early ? 'room.mark.early' : 'room.mark.late')) : null));
    // A click anywhere on a movable row selects it (the radio is small); the keyboard uses the radio itself.
    if (radio !== null) row.addEventListener('click', (ev) => { if (ev.target !== radio) { radio.checked = true; radio.focus({ preventScroll: true }); selected = original; syncControls(); } });
    return row;
  }
  /** Enables the two buttons for the selected line. A focused button that is about to be disabled hands focus to the other one first. */
  function syncControls(): void {
    const i = positionOf(selected);
    const canUp = i >= 0 && swapNeighbours(order, i, -1) !== null;
    const canDown = i >= 0 && swapNeighbours(order, i, 1) !== null;
    if (document.activeElement === upBtn && !canUp && canDown) downBtn.focus({ preventScroll: true });
    else if (document.activeElement === downBtn && !canDown && canUp) upBtn.focus({ preventScroll: true });
    upBtn.disabled = !canUp;
    downBtn.disabled = !canDown;
    for (const row of list.children) row.classList.toggle('is-selected', selected !== null && row.getAttribute('data-original') === String(selected) && row.querySelector('input') !== null);
  }
  /** Redraws the changing parts. The two move buttons are never rebuilt, so focus stays on the one that was pressed. */
  function update(): void {
    const e = evaluate(id, order);
    const t = tileTexts(e, goal, answerView(id, e));
    tiles.ticks.firstElementChild!.textContent = t.ticks;
    tiles.ghosts.firstElementChild!.textContent = t.ghosts;
    tiles.answer.firstElementChild!.textContent = t.answer;
    band.setAttribute('data-state', e.state);
    band.replaceChildren(h('div', { class: 'room-ghost' }, ghostSprite(BAND_POSE[e.state])), textColumn(e));
    list.replaceChildren(...order.map((_, i) => lineRow(e, i)));
    syncControls();
    const clearNow = e.state === 'clear' && !atStart();
    const hadFocus = (document.activeElement as HTMLElement | null)?.closest('.room-actions') ? document.activeElement!.id : '';
    actions.replaceChildren(
      h('button', { type: 'button', id: 'room-undo', class: 'start-fix', disabled: history.length === 0, onclick: undo }, sR('room.undo')),
      h('button', { type: 'button', id: 'room-reset', class: 'start-fix', onclick: reset }, sR('room.reset')),
      ...(clearNow && id === 2 ? [h('button', { type: 'button', id: 'room-next', class: 'primary start-fix', onclick: () => host.goRoom(3) }, sR('room.next.3'))] : []),
      h('button', { type: 'button', id: 'start-open', class: clearNow && id === 3 ? 'primary start-open' : 'start-open', onclick: () => host.openFull(e.source) }, sT('open')));
    if (hadFocus !== '') {
      const same = actions.querySelector<HTMLButtonElement>(`#${hadFocus}`);
      (same !== null && !same.disabled ? same : actions.querySelector<HTMLElement>('#room-reset'))?.focus({ preventScroll: true });
    }
  }
  function move(dir: -1 | 1): void {
    const i = positionOf(selected);
    const next = i < 0 ? null : swapNeighbours(order, i, dir);
    if (next === null) return;
    history = [...history, order];
    order = next;
    update();
  }
  function undo(): void {
    const back = history.at(-1);
    if (back === undefined) return;
    order = back;
    history = history.slice(0, -1);
    update();
  }
  function reset(): void {
    order = [...start];
    history = [];
    selected = null;
    update();
  }
  function build(): void {
    clear(mount);
    const reserves = tileReserves();
    tiles = { ticks: tile('ticks', reserves.ticks), ghosts: tile('ghosts', reserves.ghosts), answer: tile('answer', reserves.answer) };
    band = h('div', { class: 'room-band', id: 'room-status', role: 'status', 'aria-live': 'polite', 'aria-atomic': 'true' });
    upBtn = h('button', { type: 'button', id: 'room-up', class: 'room-move', disabled: true, onclick: () => move(-1) }, sR('room.up')) as HTMLButtonElement;
    downBtn = h('button', { type: 'button', id: 'room-down', class: 'room-move', disabled: true, onclick: () => move(1) }, sR('room.down')) as HTMLButtonElement;
    list = h('ol', { class: 'room-lines' });
    actions = h('div', { class: 'start-actions room-actions' });
    mount.append(h('section', { class: 'start-card room', 'aria-labelledby': 'room-h', id: 'start-example' },
      h('h2', { id: 'room-h', tabindex: '-1' }, sR('room.title', { n: formatNumber(id), name: sR(`room.name.${id}` as RoomKey) })),
      h('h3', { id: 'room-score-h', class: 'visually-hidden' }, sR('room.scoreHeading')),
      h('ul', { class: 'room-board', 'aria-labelledby': 'room-score-h' }, tiles.ticks, tiles.ghosts, tiles.answer),
      h('h3', { id: 'room-status-h', class: 'visually-hidden' }, sR('room.statusHeading')),
      h('div', { class: 'room-stage' }, band, reserve()),
      h('div', { class: 'room-controls', role: 'group', 'aria-labelledby': 'room-move-h' },
        h('h3', { id: 'room-move-h', class: 'visually-hidden' }, sR('room.moveGroup')),
        upBtn, downBtn, h('p', { class: 'room-note' }, sR('room.listNote'))),
      h('fieldset', { class: 'room-pick-set' },
        h('legend', { class: 'visually-hidden' }, sR('room.listHeading')), list),
      actions));
    update();
  }
  build();
  return {
    refresh: build,
    destroy: () => clear(mount),
    snapshot: () => ({ room: id, order: [...order], history: history.map((o) => [...o]), selected }),
    restore(s) {
      if (s.room !== id) return;
      order = [...s.order];
      history = s.history.map((o) => [...o]);
      selected = s.selected;
      update();
    },
  };
}
