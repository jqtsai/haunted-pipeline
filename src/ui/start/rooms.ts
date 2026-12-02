// Rooms (v10, .kiro/specs/haunted-pipeline-v10-rooms). Pure, no DOM. Three small programs whose lines the player can
// reorder. Every order is run by the real assembler, Machine and simulatePipeline (mips-subset.md "Pipeline timing
// model": forwarding on, branches resolved in ID), so wasted ticks and the result are never hard-coded.
// An order is possessed when its result (registers, memory, console) differs from the room's original order;
// the reason comes from the original trace's reads, writes and memory addresses (design.md P2 to P6).
import { assemble } from '../../core/assembler';
import { Machine } from '../../core/cpu/machine';
import type { TraceEntry } from '../../core/cpu/trace';
import { simulatePipeline } from '../../core/pipeline';
import { parseRecordMode } from '../record';

export type RoomId = 1 | 2 | 3;
export const ROOM_IDS: readonly RoomId[] = [1, 2, 3];
export type RoomState = 'haunted' | 'possessed' | 'clear';

// Room 1 is the text of src/examples/start-plain.s, unchanged (tests/ui/start/rooms.view.test.ts compares them byte for byte).
// It is written out here, not imported with ?raw, so the Playwright specs, which load view.ts in Node, can import this module.
const ROOM_1 = `main:   li    $t0, 5
        sw    $t0, 0($sp)
        lw    $t1, 0($sp)
        add   $t2, $t1, $t1
        li    $t3, 7
        li    $v0, 10
        syscall`;
const ROOM_2 = `main:   li    $t0, 4
        sw    $t0, 0($sp)
        lw    $t1, 0($sp)
        add   $t2, $t1, $t1
        lw    $t3, 0($sp)
        add   $t4, $t3, $t2
        li    $v0, 10
        syscall`;
const ROOM_3 = `main:   li    $t0, 6
        sw    $t0, 0($sp)
        lw    $t1, 0($sp)
        add   $t2, $t1, $t1
        add   $t3, $t2, $t2
        li    $t4, 9
        li    $v0, 10
        syscall`;

/** The source of a room in its original order. Room 1 is src/examples/start-plain.s unchanged. */
export function roomSource(id: RoomId): string {
  return id === 1 ? ROOM_1 : id === 2 ? ROOM_2 : ROOM_3;
}
const linesOf = (id: RoomId): string[] => roomSource(id).replace(/\n+$/, '').split('\n');
export const roomLines = (id: RoomId): readonly string[] => linesOf(id);
/** The original order: line i + 1 shows original line i + 1. */
export const identityOrder = (id: RoomId): number[] => linesOf(id).map((_, i) => i + 1);
/** The source text of an order (order[i] is the original line shown at line i + 1). */
export function orderSource(id: RoomId, order: readonly number[]): string {
  const lines = linesOf(id);
  return order.map((o) => lines[o - 1]!).join('\n');
}

/** A register or a word of memory. */
export type Place = { kind: 'reg'; id: number } | { kind: 'mem'; addr: number };
export interface RunResult {
  regs: number[];
  mem: [number, number][];
  console: string;
}
/**
 * Why an order is possessed. Lines are the new numbering; `early` now runs before `late`. The reason is always "needs":
 * the early line reads a place that the late line writes. (baseOf throws for a room where a pair is only an erase or an
 * overwrite, so a room that would need those sentences cannot be added without writing and testing them.)
 */
export interface Reason {
  early: number;
  late: number;
  /** The register or word of memory the early line reads and the late line writes. */
  shared: Place;
  /** The place whose value is wrong (the one shown as "should be ... now ..."). */
  place: Place;
  should: number;
  now: number;
  /** How many other reversed pairs there are besides the one named: reversedPairs minus 1. */
  others: number;
}
export interface Wait {
  /** The line that waits and the line it waits for (new numbering). */
  line: number;
  forLine: number;
}
export interface Evaluation {
  order: readonly number[];
  source: string;
  ticks: number;
  /** Stall plus flush cycles: one ghost each. */
  wasted: number;
  result: RunResult;
  state: RoomState;
  waits: Wait[];
  reason: Reason | null;
}

interface Run {
  ticks: number;
  wasted: number;
  result: RunResult;
  trace: readonly TraceEntry[];
  waits: Wait[];
}
function run(source: string): Run {
  const asm = assemble(source);
  if (!asm.ok) throw new Error(`room does not assemble: ${asm.errors[0]?.code ?? ''}`);
  const machine = new Machine(asm.program, { delayedBranching: false });
  const outcome = machine.run(10_000);
  if (outcome.status !== 'exited') throw new Error(`room does not exit: ${outcome.status}`);
  const trace = machine.trace;
  const p = simulatePipeline(trace, { forwarding: true, branchResolution: 'ID' });
  const waits: Wait[] = [];
  for (const hz of p.hazards) {
    if (hz.kind === 'control' || hz.kind === 'mispredict') continue;
    if (!waits.some((w) => w.line === hz.consumerLine)) waits.push({ line: hz.consumerLine, forLine: hz.producerLine });
  }
  return {
    ticks: p.totalCycles,
    wasted: p.stallCycles + p.flushCycles,
    result: { regs: machine.registers.values(), mem: machine.memory.entries(), console: machine.consoleText },
    trace,
    waits,
  };
}
/** The final registers, memory and console of any program, or null when it does not assemble or exit. */
export function resultOf(source: string): RunResult | null {
  try {
    return run(source).result;
  } catch {
    return null;
  }
}
export function sameResult(a: RunResult, b: RunResult): boolean {
  return a.console === b.console && JSON.stringify(a.regs) === JSON.stringify(b.regs) && JSON.stringify(a.mem) === JSON.stringify(b.mem);
}

// What each original line reads and writes, as place keys: "r12" for a register, "m2147479548" for a byte of memory.
interface Access { reads: Set<string>; writes: Set<string> }
function accessesOf(trace: readonly TraceEntry[]): Map<number, Access> {
  const by = new Map<number, Access>();
  for (const e of trace) {
    const a = by.get(e.line) ?? { reads: new Set<string>(), writes: new Set<string>() };
    for (const r of e.reads) a.reads.add(`r${r}`);
    for (const r of e.writes) a.writes.add(`r${r}`);
    for (const m of e.mem) for (let k = 0; k < m.size; k++) (m.write ? a.writes : a.reads).add(`m${m.addr + k}`);
    by.set(e.line, a);
  }
  return by;
}
const both = (x: Set<string>, y: Set<string>): string[] => [...x].filter((k) => y.has(k));
const toPlace = (key: string): Place => (key[0] === 'r' ? { kind: 'reg', id: Number(key.slice(1)) } : { kind: 'mem', addr: (Number(key.slice(1)) & ~3) >>> 0 });
const placeKey = (p: Place): string => (p.kind === 'reg' ? `r${p.id}` : `m${p.addr}`);
function uniquePlaces(keys: string[]): Place[] {
  const seen = new Set<string>();
  return keys.map(toPlace).filter((p) => !seen.has(placeKey(p)) && seen.add(placeKey(p)))
    .sort((x, y) => (x.kind === y.kind ? (x.kind === 'reg' ? x.id - (y as typeof x).id : (x as { addr: number }).addr - (y as { addr: number }).addr) : x.kind === 'reg' ? -1 : 1));
}
export function valueAt(r: RunResult, p: Place): number {
  return p.kind === 'reg' ? r.regs[p.id] ?? 0 : r.mem.find(([a]) => a === p.addr)?.[1] ?? 0;
}

interface Conflict { a: number; b: number; shared: string[]; damaged: string[] }
interface Base { run: Run; conflicts: Conflict[] }
const bases = new Map<RoomId, Base>();
function baseOf(id: RoomId): Base {
  const known = bases.get(id);
  if (known !== undefined) return known;
  const r = run(roomSource(id));
  const acc = accessesOf(r.trace);
  const none: Access = { reads: new Set(), writes: new Set() };
  const conflicts: Conflict[] = [];
  const n = linesOf(id).length;
  for (let a = 1; a <= n; a++) {
    for (let b = a + 1; b <= n; b++) {
      const x = acc.get(a) ?? none;
      const y = acc.get(b) ?? none;
      const raw = both(x.writes, y.reads); // b needs what a makes
      if (raw.length > 0) conflicts.push({ a, b, shared: raw, damaged: [...y.writes] });
      else if (both(x.reads, y.writes).length > 0 || both(x.writes, y.writes).length > 0) {
        throw new Error(`room ${id}: lines ${a} and ${b} only erase or overwrite each other; the rooms have no text for that`);
      }
    }
  }
  const made = { run: r, conflicts };
  bases.set(id, made);
  return made;
}

/** The conflicting pairs the order has reversed (original line numbers a < b, b now above a). */
export function reversedPairs(id: RoomId, order: readonly number[]): { a: number; b: number }[] {
  const at = new Map(order.map((o, i) => [o, i]));
  return baseOf(id).conflicts.filter((c) => at.get(c.b)! < at.get(c.a)!).map((c) => ({ a: c.a, b: c.b }));
}

/** Design P6: the pair to name, and the value to show. */
function reasonFor(id: RoomId, order: readonly number[], now: RunResult): Reason | null {
  const base = baseOf(id);
  const at = new Map(order.map((o, i) => [o, i]));
  const differs = (p: Place): boolean => valueAt(base.run.result, p) !== valueAt(now, p);
  const candidates = base.conflicts
    .filter((c) => at.get(c.b)! < at.get(c.a)!)
    .map((c) => {
      const damaged = uniquePlaces(c.damaged).filter(differs)[0] ?? uniquePlaces(c.shared).filter(differs)[0];
      return { c, early: at.get(c.b)! + 1, late: at.get(c.a)! + 1, damaged };
    })
    .sort((x, y) => Number(y.damaged !== undefined) - Number(x.damaged !== undefined) || x.early - y.early || x.late - y.late);
  const pick = candidates[0];
  if (pick === undefined) return null;
  let place = pick.damaged;
  if (place === undefined) {
    const every = uniquePlaces([...base.run.result.regs.map((_, i) => `r${i}`), ...base.run.result.mem.map(([a]) => `m${a}`), ...now.mem.map(([a]) => `m${a}`)]);
    place = every.find(differs);
    if (place === undefined) return null;
  }
  return {
    early: pick.early, late: pick.late, shared: uniquePlaces(pick.c.shared)[0]!, place,
    should: valueAt(base.run.result, place), now: valueAt(now, place), others: candidates.length - 1,
  };
}

/** Runs an order of a room and names its state. Throws only if an order does not assemble or exit (never the case for these rooms). */
export function evaluate(id: RoomId, order: readonly number[]): Evaluation {
  const source = orderSource(id, order);
  const r = run(source);
  const same = sameResult(baseOf(id).run.result, r.result);
  const state: RoomState = !same ? 'possessed' : r.wasted > 0 ? 'haunted' : 'clear';
  return { order, source, ticks: r.ticks, wasted: r.wasted, result: r.result, state, waits: r.waits, reason: same ? null : reasonFor(id, order, r.result) };
}

/**
 * Swaps the line at 0-based position `i` with its neighbour above (dir -1) or below (dir 1). The first and the last
 * line never move, so this returns null at an edge (design P9).
 */
export function swapNeighbours(order: readonly number[], i: number, dir: -1 | 1): number[] | null {
  const j = i + dir;
  const last = order.length - 1;
  if (i < 1 || i > last - 1 || j < 1 || j > last - 1) return null;
  const next = [...order];
  [next[i], next[j]] = [next[j]!, next[i]!];
  return next;
}

/** `?record=1&room=2` or `&room=3` opens that room for recording; anything else is room 1 (v10 requirement 4.10). */
export function roomFromSearch(search: string): RoomId {
  if (!parseRecordMode(search)) return 1;
  try {
    const n = new URLSearchParams(search).get('room');
    return n === '2' ? 2 : n === '3' ? 3 : 1;
  } catch {
    return 1;
  }
}

/** The register that holds the answer of a room: $t4 in room 2 (4 + 4 + 4), $t3 in room 3 (6 doubled twice). Room 1 has no such tile. */
export function answerPlace(id: RoomId): Place {
  return { kind: 'reg', id: id === 2 ? 12 : 11 };
}
/** What the "Answer" tile shows: the answer register, or the first other place that differs when the answer register is right. */
export interface AnswerView { place: Place; should: number; now: number; ok: boolean }
export function answerView(id: RoomId, e: Evaluation): AnswerView {
  const base = baseOf(id).run.result;
  const answer = answerPlace(id);
  const differs = (p: Place): boolean => valueAt(base, p) !== valueAt(e.result, p);
  let place = answer;
  if (!differs(answer)) {
    const every = uniquePlaces([...base.regs.map((_, i) => `r${i}`), ...base.mem.map(([a]) => `m${a}`), ...e.result.mem.map(([a]) => `m${a}`)]);
    place = every.find(differs) ?? answer;
  }
  return { place, should: valueAt(base, place), now: valueAt(e.result, place), ok: !differs(place) };
}
function perms<T>(a: readonly T[]): T[][] {
  if (a.length <= 1) return [[...a]];
  return a.flatMap((x, i) => perms([...a.slice(0, i), ...a.slice(i + 1)]).map((p) => [x, ...p]));
}
/** Every order of the movable lines (the first and the last line stay): 120 for room 1, 720 for rooms 2 and 3. */
export function allOrders(id: RoomId): number[][] {
  const o = identityOrder(id);
  return perms(o.slice(1, -1)).map((mid) => [o[0]!, ...mid, o[o.length - 1]!]);
}
const everything = new Map<RoomId, Evaluation[]>();
/** Evaluates every order once per room and keeps the result. */
export function allEvaluations(id: RoomId): readonly Evaluation[] {
  let all = everything.get(id);
  if (all === undefined) {
    all = allOrders(id).map((o) => evaluate(id, o));
    everything.set(id, all);
  }
  return all;
}
/**
 * The goals of a room, found by evaluating every order and not written down: the fewest ticks of an order that keeps
 * the answer and has no ghost, and the fewest ghosts among the orders that keep the answer (0 when one is clear).
 */
export function goalOf(id: RoomId): { ticks: number; ghosts: number } {
  const same = allEvaluations(id).filter((e) => e.state !== 'possessed');
  const clean = same.filter((e) => e.state === 'clear');
  return { ticks: Math.min(...(clean.length > 0 ? clean : same).map((e) => e.ticks)), ghosts: Math.min(...same.map((e) => e.wasted)) };
}
