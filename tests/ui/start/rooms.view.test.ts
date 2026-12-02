// @vitest-environment jsdom
// v10 rooms page (.kiro/specs/haunted-pipeline-v10-rooms requirement 4): line cards, buttons, focus, the live region and
// the exact texts of the brief. Numbers come from evaluate() on the same orders, never from literals, except the
// sentences the brief quotes.
import { beforeEach, describe, expect, it } from 'vitest';
import { START_SOURCE } from '../../../src/examples';
import { LANGS, setLang } from '../../../src/ui/i18n';
import { evaluate, identityOrder, reversedPairs, roomFromSearch, roomLines, roomSource, swapNeighbours } from '../../../src/ui/start/rooms';
import { mountRoom } from '../../../src/ui/start/roomsView';
import { ROOM_COPY, ROOM_KEYS } from '../../../src/ui/start/roomsCopy';
import { placeholders } from '../../../src/ui/i18n';
import { mountStartView } from '../../../src/ui/start/view';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

let mount: HTMLElement;
let opened: string | null;
function open(room: 1 | 2 | 3): void {
  document.body.innerHTML = '<main><div id="m"></div></main>';
  mount = document.getElementById('m')!;
  opened = null;
  mountStartView(mount, { source: START_SOURCE, room, openFull: (s) => { opened = s; }, announce: () => {} });
}
const q = (sel: string) => mount.querySelector<HTMLElement>(sel);
const btn = (sel: string) => q(sel) as HTMLButtonElement;
const card = (line: number) => mount.querySelectorAll<HTMLElement>('.room-line')[line - 1]!;
/** The radio of the line shown at position `line`. */
const radio = (line: number) => card(line).querySelector<HTMLInputElement>('input[type=radio]')!;
const up = () => btn('#room-up');
const down = () => btn('#room-down');
/** Selects the line at position `line` and presses Move up (-1) or Move down (1) `times` times. */
function pick(line: number, dir?: -1 | 1, times = 1): void {
  radio(line).click();
  for (let i = 0; i < times && dir !== undefined; i++) (dir === -1 ? up() : down()).click();
}
const tile = (name: 'ticks' | 'ghosts' | 'answer') => q(`[data-tile=${name}] .room-tile-text`)!.textContent;
const primary = () => [...mount.querySelectorAll('button.primary')].map((b) => b.id);
beforeEach(() => setLang('en'));
describe('room 3 at the start', () => {
  beforeEach(() => open(3));
  it('shows the state word and the "Careful" sentence in the live region', () => {
    const live = q('#room-status')!;
    expect(live.getAttribute('role')).toBe('status');
    expect(live.getAttribute('aria-live')).toBe('polite');
    expect(q('#room-status .room-word')!.textContent).toBe('Haunted');
    expect(q('#room-status .room-careful')!.textContent).toBe('Careful: the nearest line is not always the right one.');
    expect(q('#room-status .room-sentence')).toBeNull();
  });
  it('has the three score tiles before any move, with the exact words', () => {
    expect([tile('ticks'), tile('ghosts'), tile('answer')]).toEqual(['Ticks 13, goal 12', 'Ghosts 1, goal 0', 'Answer $t3 = 24']);
    expect(mount.querySelectorAll('.room-board > li')).toHaveLength(3);
  });
  it('the page top says what the rooms are about, and there is no stations card and no Run', () => {
    expect(q('#start-title')!.textContent).toBe('A program can be fast and wrong.');
    expect(q('.start-lead')!.textContent).toBe('Move lines until no ghost is left and the answer is still right.');
    expect(q('.start-line-card')).toBeNull();
    expect(q('#start-run')).toBeNull();
  });
  it('is one list of 8 line cards with number, code, caption and no timeline', () => {
    expect(mount.querySelectorAll('.room-lines > li')).toHaveLength(8);
    expect(q('table')).toBeNull();
    expect([...mount.querySelectorAll('.room-cap')].map((c) => c.textContent)).toEqual([
      'put 6 in a box', 'save it to memory', 'bring it back', 'double it', 'double it again', 'put 9 in another box', 'get ready to stop', 'stop']);
    expect(card(1).querySelector('code')!.textContent).toBe('main: li $t0, 6');
    expect(card(1).querySelector('.room-no')!.textContent).toBe('1');
  });
  it('the first and last lines have no radio; each of the 6 movable lines has one native radio named "Select line n"', () => {
    expect(card(1).querySelector('input')).toBeNull();
    expect(card(8).querySelector('input')).toBeNull();
    expect(mount.querySelectorAll('input[type=radio]')).toHaveLength(6);
    for (let n = 2; n <= 7; n++) {
      expect(radio(n).getAttribute('aria-label')).toBe(`Select line ${n}`);
      expect(radio(n).name).toBe('room-line');
      expect(radio(n).checked).toBe(false);
    }
  });
  it('there is one pair of native buttons, "Move up" and "Move down", above the list, disabled until a line is selected', () => {
    expect(mount.querySelectorAll('.room-line button')).toHaveLength(0);
    expect(up().tagName).toBe('BUTTON');
    expect([up().textContent, down().textContent]).toEqual(['Move up', 'Move down']);
    expect(up().disabled && down().disabled).toBe(true);
    expect(up().compareDocumentPosition(q('.room-lines')!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    radio(5).click();
    expect(up().disabled).toBe(false);
    expect(down().disabled).toBe(false);
    radio(2).click();
    expect(up().disabled).toBe(true); // line 2 cannot go above the first line
    radio(7).click();
    expect(down().disabled).toBe(true);
  });
  it('the ghost sits on the line that waits, with "waits for line N"', () => {
    const e = evaluate(3, identityOrder(3));
    expect(e.waits).toHaveLength(1);
    const w = e.waits[0]!;
    expect(card(w.line).querySelector('.room-wait')!.textContent).toBe(`waits for line ${w.forLine}`);
    expect(card(w.line).querySelector('.room-wait svg')!.getAttribute('aria-hidden')).toBe('true');
    expect(mount.querySelectorAll('.room-wait')).toHaveLength(1);
  });
  it('moving line 5 up: tiles, word, sentence, the shared register, marks, a possessed pose, focus on the button, selection kept', () => {
    radio(5).click();
    up().focus();
    up().click();
    const e = evaluate(3, swapNeighbours(identityOrder(3), 4, -1)!);
    expect(e.state).toBe('possessed');
    expect([tile('ticks'), tile('ghosts'), tile('answer')]).toEqual(['Ticks 12, goal 12', 'Ghosts 0, goal 0', 'Answer $t3: should be 24, now 0']);
    expect(q('#room-status')!.getAttribute('data-state')).toBe('possessed');
    expect(q('#room-status .room-word')!.textContent).toBe('Possessed');
    expect(q('#room-status .room-sentence')!.textContent).toBe('The ghost is gone, but the answer changed. This program is possessed.');
    expect(q('#room-status .room-why')!.textContent).toBe('Line 4 uses $t2, but $t2 is not ready until line 5. $t3 should be 24. Now it is 0.');
    expect(q('#room-status svg')!.getAttribute('data-ghost-pose')).toBe('possessed');
    expect(card(4).textContent).toContain('runs too early');
    expect(card(5).textContent).toContain('runs too late');
    expect(card(4).querySelector('.room-mark svg')!.getAttribute('aria-hidden')).toBe('true');
    expect(document.activeElement).toBe(up()); // focus stays on the pressed button
    expect(radio(4).checked).toBe(true); // the moved line is still selected, now at position 4
    expect(radio(4).getAttribute('aria-label')).toBe('Select line 4');
    expect(primary()).toEqual([]);
  });
  it('a second press of Move up at the same place moves the same line again', () => {
    radio(6).click();
    up().click();
    up().click();
    expect([...mount.querySelectorAll('.room-line code')].map((c) => c.textContent)[3]).toBe('li $t4, 9');
    expect(radio(4).checked).toBe(true);
    expect(q('#room-status .room-word')!.textContent).toBe('Clear');
  });
  it('possessed with a ghost left says the shorter sentence', () => {
    pick(2, 1); // sw below lw: lw reads memory before the store
    const e = evaluate(3, swapNeighbours(identityOrder(3), 1, 1)!);
    expect(e.state).toBe('possessed');
    expect(q('#room-status .room-sentence')!.textContent).toBe(e.wasted === 0 ? 'The ghost is gone, but the answer changed. This program is possessed.' : 'The answer changed. This program is possessed.');
  });
  it('focus goes to the other button when the pressed one becomes disabled at an edge', () => {
    radio(3).click();
    up().focus();
    up().click(); // line 3 is now line 2: Move up is disabled there
    expect(up().disabled).toBe(true);
    expect(document.activeElement).toBe(down());
    down().click();
    down().click();
    expect(document.activeElement).toBe(down());
    for (let i = 0; i < 6; i++) if (!down().disabled) down().click();
    expect(down().disabled).toBe(true);
    expect(document.activeElement).toBe(up());
  });
  it('Undo goes back one move and keeps the selection, Start over goes back to the beginning, and both keep a focus target', () => {
    expect(btn('#room-undo').disabled).toBe(true);
    pick(5, -1);
    up().click();
    expect(btn('#room-undo').disabled).toBe(false);
    btn('#room-undo').focus();
    btn('#room-undo').click();
    expect(mount.querySelectorAll('.room-line code')[3]!.textContent).toBe(evaluate(3, swapNeighbours(identityOrder(3), 4, -1)!).source.split('\n')[3]!.trim().replace(/\s+/g, ' '));
    expect(radio(4).checked).toBe(true);
    expect(document.activeElement!.id).toBe('room-undo');
    btn('#room-undo').click();
    expect(document.activeElement!.id).toBe('room-reset'); // Undo became disabled
    btn('#room-reset').click();
    expect(q('#room-status .room-careful')!.textContent).toBe('Careful: the nearest line is not always the right one.');
    expect(document.activeElement!.id).toBe('room-reset');
    expect(mount.querySelector('input:checked')).toBeNull();
    expect(up().disabled && down().disabled).toBe(true);
    expect([...mount.querySelectorAll('.room-line code')].map((c) => c.textContent)).toEqual(evaluate(3, identityOrder(3)).source.split('\n').map((l) => l.trim().replace(/\s+/g, ' ')));
  });
  it('a clear room says the exact text and makes "Open the full simulator" the one filled button', () => {
    pick(6, -1, 2); // li $t4 up two lines
    const e = evaluate(3, [1, 2, 3, 6, 4, 5, 7, 8]);
    expect(e.state).toBe('clear');
    expect(q('#room-status .room-word')!.textContent).toBe('Clear');
    expect(q('#room-status .room-sentence')!.textContent).toBe(`Room cleared. ${evaluate(3, identityOrder(3)).ticks} ticks became ${e.ticks}, and the answer is the same.`);
    expect([tile('ticks'), tile('ghosts'), tile('answer')]).toEqual(['Ticks 12, goal 12', 'Ghosts 0, goal 0', 'Answer $t3 = 24']);
    expect(primary()).toEqual(['start-open']);
    btn('#start-open').click();
    expect(opened).toBe(e.source);
  });
  it('the band has its own pose in each state', () => {
    expect(q('#room-status svg')!.getAttribute('data-ghost-pose')).toBe('stall');
    pick(5, -1);
    expect(q('#room-status svg')!.getAttribute('data-ghost-pose')).toBe('possessed');
    btn('#room-reset').click();
    pick(6, -1, 2);
    expect(q('#room-status svg')!.getAttribute('data-ghost-pose')).toBe('guide');
  });
  it('the hidden copy that keeps the band and the tiles the same height is aria-hidden and outside the live region', () => {
    const reserve = q('.room-reserve')!;
    expect(reserve.getAttribute('aria-hidden')).toBe('true');
    expect(q('#room-status')!.contains(reserve)).toBe(false);
    expect(reserve.textContent).toContain('Possessed');
    expect(reserve.textContent).toContain('other pairs are in the wrong order too.');
    for (const t of mount.querySelectorAll<HTMLElement>('.room-tile')) expect(t.dataset['reserve']!.length).toBeGreaterThan(0);
  });
});
describe('room 2', () => {
  beforeEach(() => open(2));
  it('shows the page top, the tiles and the captions, and no ghost-free claim at the start', () => {
    expect(q('#start-title')!.textContent).toBe('A program can be fast and wrong.');
    expect(q('.start-lead')!.textContent).toBe('Move lines until no ghost is left and the answer is still right.');
    const e = evaluate(2, identityOrder(2));
    expect([tile('ticks'), tile('ghosts'), tile('answer')]).toEqual([`Ticks ${e.ticks}, goal 12`, `Ghosts ${e.wasted}, goal 0`, 'Answer $t4 = 12']);
    expect(q('#room-status .room-word')!.textContent).toBe('Haunted');
    expect([...mount.querySelectorAll('.room-cap')].map((c) => c.textContent)).toEqual([
      'put 4 in a box', 'save it to memory', 'bring it back', 'double it', 'bring it back again', 'add the two', 'get ready to stop', 'stop']);
    expect(mount.querySelectorAll('.room-wait')).toHaveLength(e.waits.length);
    expect(primary()).toEqual([]);
    expect(q('#room-h')!.textContent).toBe('Room 2 of 3: Two ghosts');
    expect(q('.room-lead')).toBeNull();
  });
  it('clearing it makes "Next room: the trap" the one filled button and it opens room 3 with focus on its heading', () => {
    pick(4, 1); // add $t2 below lw $t3: the ghost between them is gone and the answer is the same
    const e = evaluate(2, swapNeighbours(identityOrder(2), 3, 1)!);
    expect(e.state).toBe('clear');
    expect(q('#room-status .room-sentence')!.textContent).toBe(`Room cleared. ${evaluate(2, identityOrder(2)).ticks} ticks became ${e.ticks}, and the answer is the same.`);
    expect(primary()).toEqual(['room-next']);
    expect(btn('#room-next').textContent).toBe('Next room: the trap');
    btn('#room-next').click();
    expect(q('#room-h')!.textContent).toBe('Room 3 of 3: The trap');
    expect(document.activeElement).toBe(q('#room-h'));
  });
  it('the captions travel with their lines', () => {
    pick(4, 1);
    expect(card(4).querySelector('.room-cap')!.textContent).toBe('bring it back again');
    expect(card(5).querySelector('.room-cap')!.textContent).toBe('double it');
  });
  it('a possessed order names how many other pairs are reversed', () => {
    pick(6, -1, 4); // add $t4 up to line 2: above lw $t3 and add $t2, which it needs
    const e = evaluate(2, [1, 6, 2, 3, 4, 5, 7, 8]);
    expect(e.state).toBe('possessed');
    expect(reversedPairs(2, e.order).length).toBe(2);
    expect(q('#room-status .room-why')!.textContent!.endsWith('1 other pair is in the wrong order too.')).toBe(true);
  });
  it('the snapshot keeps the order, the history and the selection, and a new view built from it shows them', () => {
    const host = { openFull: () => {}, goRoom: () => {} };
    const slot = document.createElement('div');
    document.body.append(slot);
    const v = mountRoom(slot, 2, host);
    slot.querySelectorAll<HTMLInputElement>('.room-line')[3]!.querySelector('input')!.click();
    slot.querySelector<HTMLButtonElement>('#room-down')!.click();
    const snap = v.snapshot();
    expect(snap).toEqual({ room: 2, order: [1, 2, 3, 5, 4, 6, 7, 8], history: [[1, 2, 3, 4, 5, 6, 7, 8]], selected: 4 });
    const again = document.createElement('div');
    mountRoom(again, 2, host, snap);
    expect(again.querySelector<HTMLInputElement>('input:checked')!.value).toBe('4');
    expect(again.querySelector<HTMLInputElement>('input:checked')!.getAttribute('aria-label')).toBe('Select line 5');
    expect(again.querySelector<HTMLButtonElement>('#room-undo')!.disabled).toBe(false);
  });
});
describe('room 1 hands over to room 2', () => {
  it('after its move the one button that looks filled is "Next room: two ghosts"; Put it back and Open stay secondary', () => {
    open(1);
    btn('#start-run').click();
    expect(q('#start-next')).toBeNull();
    btn('#start-fix').click();
    expect(btn('#start-next').textContent).toBe('Next room: two ghosts');
    expect(primary()).toEqual([]);
    btn('#start-next').click();
    expect(q('#room-h')!.textContent).toBe('Room 2 of 3: Two ghosts');
    expect(document.activeElement).toBe(q('#room-h'));
  });
});

describe('room 1 source', () => {
  it('is src/examples/start-plain.s, unchanged', () => {
    expect(roomLines(1).join('\n')).toBe(readFileSync(resolve(__dirname, '../../../src/examples/start-plain.s'), 'utf8').replace(/\n+$/, ''));
    expect(roomSource(1).replace(/\n+$/, '')).toBe(START_SOURCE.replace(/\n+$/, ''));
  });
});
describe('the address and the copy', () => {
  it('?record=1&room=2 and room=3 open that room; anything else is room 1', () => {
    expect(roomFromSearch('?record=1&room=2')).toBe(2);
    expect(roomFromSearch('?room=3&record=1')).toBe(3);
    expect(roomFromSearch('?record=1&room=4')).toBe(1);
    expect(roomFromSearch('?room=2')).toBe(1);
    expect(roomFromSearch('')).toBe(1);
  });
  it('opens room 3 directly for recording', () => {
    open(3);
    expect(q('#room-h')!.textContent).toBe('Room 3 of 3: The trap');
  });
  it.each(LANGS)('%s has every key with the English placeholders', (lang) => {
    const c = ROOM_COPY[lang]!;
    expect(Object.keys(c).sort()).toEqual([...ROOM_KEYS].sort());
    for (const k of ROOM_KEYS) expect(placeholders(c[k]), `${lang} ${k}`).toEqual(placeholders(ROOM_COPY['en']![k]));
  });
  it('Traditional Chinese uses the sentences of the brief', () => {
    const c = ROOM_COPY['zh-TW']!;
    expect(c['room.gone']).toBe('鬼不見了，但答案變了。這支程式被附身了。');
    expect(c['room.cleared']).toBe('清空了。{from}變 {to} 拍，答案沒變。');
    expect(c['room.hero.title']).toBe('程式可以很快，但答案是錯的。');
    expect(c['room.hero.lead']).toBe('移動程式行，直到鬼都不見，而且答案還是對的。');
    expect(c['room.careful']).toBe('小心：最近的那一行，不一定是對的那一行。');
    expect(c['why.needs']).toBe('第 {early} 行要用 {shared}，但 {shared} 要到第 {late} 行才準備好。');
    expect(c['why.value.reg']).toBe('{place} 應該是 {should}，現在變成 {now}。');
    expect(c['room.state.clear']).toBe('清空');
    expect([c['room.mark.early'], c['room.mark.late']]).toEqual(['太早', '太晚']);
    setLang('zh-TW');
    open(3);
    expect(q('#start-title')!.textContent).toBe('程式可以很快，但答案是錯的。');
    expect(q('#room-status .room-careful')!.textContent).toBe('小心：最近的那一行，不一定是對的那一行。');
    pick(5, -1);
    expect(q('#room-status .room-why')!.textContent).toBe('第 4 行要用 $t2，但 $t2 要到第 5 行才準備好。$t3 應該是 24，現在變成 0。'); // no space after the full stop
    expect(card(4).textContent).toContain('太早');
    expect(card(5).textContent).toContain('太晚');
    pick(6, -1, 2); // already moved: undo through reset, then clear it
    btn('#room-reset').click();
    pick(6, -1, 2);
    expect(q('#room-status .room-word')!.textContent).toBe('清空');
    setLang('en');
  });
  it('the source file says the non-English text is machine-translated', () => {
    expect(readFileSync(resolve(__dirname, '../../../src/ui/start/roomsCopy.ts'), 'utf8')).toMatch(/machine-translated/);
  });
  it.each(LANGS)('%s: every room renders with no empty text and a possessed sentence', (lang) => {
    setLang(lang);
    open(3);
    pick(5, -1);
    const live = q('#room-status')!.textContent! + tile('answer')! + tile('ticks')! + q('.start-lead')!.textContent!;
    expect(live).toMatch(/24/);
    expect(live).not.toMatch(/\{|undefined/);
    expect(q('#room-status .room-why')!.textContent).toContain('$t2');
    for (const b of mount.querySelectorAll('button')) expect((b.textContent ?? '').trim()).not.toBe('');
    setLang('en');
  });
  it('mentions no school, course, person, assignment or other product, and no "first" or "only" claim', () => {
    const text = JSON.stringify(ROOM_COPY['en']);
    expect(text).not.toMatch(/MARS|SPIM|university|course|class|homework|first to|the first (to|one)|only one|the only|no one else/i);
  });
});
