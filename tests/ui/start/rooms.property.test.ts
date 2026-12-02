// v10 rooms, properties P1 to P9 (.kiro/specs/haunted-pipeline-v10-rooms/design.md). Exhaustive over every order of
// the movable lines of each room (the first and last line never move), not a sample.
import { describe, expect, it } from 'vitest';
import { registerName } from '../../../src/core/isa';
import { setLang } from '../../../src/ui/i18n';
import { allOrders as libOrders, answerPlace, answerView, evaluate, goalOf, identityOrder, reversedPairs, roomLines, roomSource, ROOM_IDS, swapNeighbours, valueAt, type Evaluation, type RoomId } from '../../../src/ui/start/rooms';
import { ROOM_KEYS, othersSentence, placeText, reasonSentence, tileTexts, whyText } from '../../../src/ui/start/roomsCopy';

function perms<T>(a: T[]): T[][] {
  if (a.length <= 1) return [a];
  return a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
}
function allOrders(id: RoomId): number[][] {
  const o = identityOrder(id);
  return perms(o.slice(1, -1)).map((mid) => [o[0]!, ...mid, o[o.length - 1]!]);
}
const memo = new Map<string, Evaluation>();
function ev(id: RoomId, order: readonly number[]): Evaluation {
  const key = `${id}:${order.join(',')}`;
  let e = memo.get(key);
  if (e === undefined) { e = evaluate(id, order); memo.set(key, e); }
  return e;
}
// An independent count that does not use rooms.ts: every line is one real instruction; with forwarding the only stall
// is a lw whose register the next line reads (mips-subset.md, load-use hazard: 1 stall). Registers are read from the text.
const regs = (text: string): string[] => text.replace(/^\s*\w+:/, '').trim().match(/\$\w+/g) ?? [];
const op = (text: string): string => text.replace(/^\s*\w+:/, '').trim().split(/\s+/)[0]!;
function reads(text: string): string[] {
  const r = regs(text);
  switch (op(text)) {
    case 'lw': return r.slice(1);
    case 'sw': return r;
    case 'add': return r.slice(1);
    default: return [];
  }
}
function countTicks(lines: string[]): { ticks: number; wasted: number } {
  let wasted = 0;
  lines.forEach((l, i) => {
    const next = lines[i + 1];
    if (op(l) === 'lw' && next !== undefined && reads(next).includes(regs(l)[0]!)) wasted++;
  });
  return { ticks: lines.length + 4 + wasted, wasted };
}

describe.each(ROOM_IDS)('room %i', (id) => {
  const orders = allOrders(id);
  const evals = orders.map((o) => ev(id, o));
  it('checks every order of the movable lines', () => {
    const n = roomLines(id).length - 2;
    expect(orders).toHaveLength([...Array(n).keys()].reduce((f, k) => f * (k + 1), 1));
    expect(new Set(orders.map((o) => o.join(','))).size).toBe(orders.length);
    for (const o of orders) { expect(o[0]).toBe(1); expect(o.at(-1)).toBe(o.length); }
    const count = (s: string) => evals.filter((e) => e.state === s).length;
    console.log(`room ${id}: ${orders.length} orders, haunted ${count('haunted')}, possessed ${count('possessed')}, clear ${count('clear')}, possessed with no ghost ${evals.filter((e) => e.state === 'possessed' && e.wasted === 0).length}`);
  });
  it('the room starts with main: and ends with li $v0, 10 and syscall', () => {
    const lines = roomLines(id);
    expect(lines[0]).toMatch(/^main:/);
    expect(lines.at(-2)).toMatch(/li\s+\$v0, 10$/);
    expect(lines.at(-1)).toMatch(/syscall$/);
    expect(identityOrder(id)).toEqual(lines.map((_, i) => i + 1));
  });
  it('P1: ticks and wasted ticks equal a count that does not use rooms.ts', () => {
    orders.forEach((o, i) => {
      const e = evals[i]!;
      expect({ ticks: e.ticks, wasted: e.wasted }, e.source).toEqual(countTicks(e.source.split('\n')));
    });
  });
  it('P2: the state follows the result and the wasted ticks', () => {
    const base = ev(id, identityOrder(id));
    for (const e of evals) {
      const same = JSON.stringify(e.result) === JSON.stringify(base.result);
      expect(e.state, e.source).toBe(!same ? 'possessed' : e.wasted > 0 ? 'haunted' : 'clear');
    }
    expect(base.state).toBe('haunted');
  });
  it('P3: possessed if and only if at least one conflicting pair is reversed', () => {
    for (const e of evals) expect(e.state === 'possessed', e.source).toBe(reversedPairs(id, e.order).length > 0);
  });
  it('P4: every possessed order has a reason with a value that really differs, naming a reversed pair', () => {
    const base = ev(id, identityOrder(id));
    for (const e of evals.filter((x) => x.state === 'possessed')) {
      const r = e.reason!;
      expect(r, e.source).not.toBeNull();
      expect(r.should).not.toBe(r.now);
      expect(valueAt(base.result, r.place)).toBe(r.should);
      expect(valueAt(e.result, r.place)).toBe(r.now);
      // the early line now sits above the late one although it came after it
      expect(r.early).toBeLessThan(r.late);
      expect(e.order[r.early - 1]!).toBeGreaterThan(e.order[r.late - 1]!);
    }
    for (const e of evals.filter((x) => x.state !== 'possessed')) expect(e.reason).toBeNull();
  });
  it('P5: a clear order exists, and the fewest neighbour swaps to one is as designed', () => {
    const clear = evals.filter((e) => e.state === 'clear');
    expect(clear.length).toBeGreaterThan(0);
    const start = identityOrder(id);
    const seen = new Map<string, number>([[start.join(','), 0]]);
    let frontier = [start];
    let found = -1;
    for (let d = 0; found < 0 && frontier.length > 0; d++) {
      const next: number[][] = [];
      for (const o of frontier) {
        if (ev(id, o).state === 'clear') { found = d; break; }
        for (let i = 1; i < o.length - 1; i++) {
          const s = swapNeighbours(o, i, 1);
          if (s !== null && !seen.has(s.join(','))) { seen.set(s.join(','), d + 1); next.push(s); }
        }
      }
      frontier = next;
    }
    expect({ ticks: ev(id, start).ticks, ghosts: ev(id, start).wasted, clearTicks: Math.min(...clear.map((e) => e.ticks)), swaps: found })
      .toEqual({ 1: { ticks: 12, ghosts: 1, clearTicks: 11, swaps: 1 }, 2: { ticks: 14, ghosts: 2, clearTicks: 12, swaps: 1 }, 3: { ticks: 13, ghosts: 1, clearTicks: 12, swaps: 2 } }[id]);
  });
  it('P8 and P9: a move and its move back give the same order and state; the first and last line never move', () => {
    for (const o of orders) {
      expect(swapNeighbours(o, 0, -1)).toBeNull();
      expect(swapNeighbours(o, 0, 1)).toBeNull();
      expect(swapNeighbours(o, o.length - 1, 1)).toBeNull();
      expect(swapNeighbours(o, o.length - 1, -1)).toBeNull();
      expect(swapNeighbours(o, 1, -1)).toBeNull();
      expect(swapNeighbours(o, o.length - 2, 1)).toBeNull();
      for (let i = 1; i < o.length - 1; i++) for (const dir of [-1, 1] as const) {
        const moved = swapNeighbours(o, i, dir);
        if (moved === null) continue;
        expect(moved[0]).toBe(1);
        expect(moved.at(-1)).toBe(o.length);
        const back = swapNeighbours(moved, i + dir, (-dir) as -1 | 1)!;
        expect(back).toEqual(o);
        expect(ev(id, back).state).toBe(ev(id, o).state);
      }
    }
  });
});

describe('P7: room 3, line 5 moved up once', () => {
  it('removes the ghost and is possessed, with $t3 should be 24, now 0', () => {
    const o = swapNeighbours(identityOrder(3), 4, -1)!;
    const e = ev(3, o);
    expect(e.state).toBe('possessed');
    expect(e.wasted).toBe(0);
    expect(e.reason).toMatchObject({ early: 4, late: 5, shared: { kind: 'reg', id: 10 }, place: { kind: 'reg', id: 11 }, should: 24, now: 0, others: 0 }); // shared is $t2
    expect(roomSource(3).split('\n')[4]).toMatch(/\$t3/);
  });
});

// v10 round 2 (.kiro/specs/haunted-pipeline-v10-rooms, review of Step 1): scoreboard, goals, named shared place, count of other pairs.
// What each original line writes and reads, read from its text (li, sw, lw, add only), so these checks do not use rooms.ts.
function effects(text: string): { writes: string[]; reads: string[] } {
  const r = regs(text);
  switch (op(text)) {
    case 'li': return { writes: [r[0]!], reads: [] };
    case 'sw': return { writes: ['mem'], reads: r };
    case 'lw': return { writes: [r[0]!], reads: ['mem', r[1]!] };
    case 'add': return { writes: [r[0]!], reads: r.slice(1) };
    default: return { writes: [], reads: [] };
  }
}
const nameOf = (p: { kind: 'reg'; id: number } | { kind: 'mem'; addr: number }): string => (p.kind === 'mem' ? 'mem' : registerName(p.id));
describe.each(ROOM_IDS.filter((r) => r !== 1))('room %i: scoreboard and sentences', (id) => {
  setLang('en');
  const orders = allOrders(id);
  const evals = orders.map((o) => ev(id, o));
  const base = ev(id, identityOrder(id));
  const possessed = evals.filter((e) => e.state === 'possessed');
  it('the library lists the same orders as the test does', () => {
    expect(libOrders(id).map((o) => o.join(',')).sort()).toEqual(orders.map((o) => o.join(',')).sort());
  });
  it('P11: the goals are the fewest ticks of an order with the same answer and no ghost, counted without rooms.ts', () => {
    const kept = orders.filter((_, i) => evals[i]!.state !== 'possessed');
    const counted = kept.map((o) => countTicks(o.map((n) => roomLines(id)[n - 1]!)));
    const goal = goalOf(id);
    expect(goal.ticks).toBe(Math.min(...counted.filter((c) => c.wasted === 0).map((c) => c.ticks)));
    expect(goal.ghosts).toBe(Math.min(...counted.map((c) => c.wasted)));
    expect(goal).toEqual({ 2: { ticks: 12, ghosts: 0 }, 3: { ticks: 12, ghosts: 0 } }[id as 2 | 3]);
  });
  it('P12: the number of other pairs shown is reversedPairs minus the named one, in every possessed order', () => {
    for (const e of possessed) {
      const n = reversedPairs(id, e.order).length;
      expect(n, e.source).toBeGreaterThan(0);
      expect(e.reason!.others, e.source).toBe(n - 1);
      const text = othersSentence(e.reason!);
      if (n === 1) expect(text).toBe('');
      else if (n === 2) expect(text).toBe('1 other pair is in the wrong order too.');
      else expect(text).toBe(`${n - 1} other pairs are in the wrong order too.`);
      expect(whyText(e.reason!).endsWith(text)).toBe(true);
    }
    expect(Math.max(...possessed.map((e) => e.reason!.others))).toBeGreaterThan(1); // both texts are reached in these rooms
    expect(possessed.some((e) => e.reason!.others === 1)).toBe(true);
  });
  it('P13: the shared place is written by the late line and read by the early line, in every possessed order', () => {
    for (const e of possessed) {
      const r = e.reason!;
      const early = effects(roomLines(id)[e.order[r.early - 1]! - 1]!);
      const late = effects(roomLines(id)[e.order[r.late - 1]! - 1]!);
      expect(late.writes, e.source).toContain(nameOf(r.shared));
      expect(early.reads, e.source).toContain(nameOf(r.shared));
      expect(reasonSentence(r), e.source).toBe(`Line ${r.early} uses ${r.shared.kind === 'mem' ? 'the value in memory' : registerName((r.shared as { id: number }).id)}, but ${r.shared.kind === 'mem' ? 'the value in memory' : registerName((r.shared as { id: number }).id)} is not ready until line ${r.late}.`);
    }
  });
  it('P14: every possessed order is a "needs" order, so there is no text for erasing or overwriting; no pair is only an erase or an overwrite', () => {
    // evaluate() throws for a pair that is only an erase or an overwrite; reaching here with all 720 orders means none exists.
    expect(possessed.length).toBeGreaterThan(0);
    for (const e of possessed) expect(e.reason, e.source).not.toBeNull();
    expect(ROOM_KEYS.filter((k) => /erases|overwrites/.test(k))).toEqual([]); // the texts were removed, not left unreachable
  });
  it('P15: the answer tile shows the answer register; when that one is right it shows another place that differs', () => {
    const answer = answerPlace(id);
    expect(nameOf(answer)).toBe(id === 2 ? '$t4' : '$t3');
    for (const e of evals) {
      const a = answerView(id, e);
      expect(a.should).toBe(valueAt(base.result, a.place));
      expect(a.now).toBe(valueAt(e.result, a.place));
      expect(a.ok, e.source).toBe(e.state !== 'possessed');
      if (e.state === 'possessed') {
        expect(a.should).not.toBe(a.now);
        if (valueAt(base.result, answer) !== valueAt(e.result, answer)) expect(a.place).toEqual(answer);
      } else {
        expect(a.place).toEqual(answer);
      }
    }
  });
  it('P16: the three tiles say the exact words', () => {
    const goal = goalOf(id);
    const t0 = tileTexts(base, goal, answerView(id, base));
    const should = id === 2 ? 12 : 24;
    expect(t0).toEqual({ ticks: `Ticks ${base.ticks}, goal 12`, ghosts: `Ghosts ${base.wasted}, goal 0`, answer: `Answer ${id === 2 ? '$t4' : '$t3'} = ${should}` });
    expect(t0.ticks).toBe(id === 2 ? 'Ticks 14, goal 12' : 'Ticks 13, goal 12');
    for (const e of possessed) {
      const t = tileTexts(e, goal, answerView(id, e));
      expect(t.answer, e.source).toBe(`Answer ${placeText(answerView(id, e).place)}: should be ${answerView(id, e).should}, now ${answerView(id, e).now}`);
    }
    const p7 = tileTexts(ev(3, swapNeighbours(identityOrder(3), 4, -1)!), goalOf(3), answerView(3, ev(3, swapNeighbours(identityOrder(3), 4, -1)!)));
    expect(p7.answer).toBe('Answer $t3: should be 24, now 0');
  });
});
