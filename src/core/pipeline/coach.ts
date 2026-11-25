// Exorcism coach (v2 R5): for a load-use ghost, find a later independent instruction in the same
// basic block that can move between the load and its use. It never edits anything; it only
// describes the move.
//
// mips-subset.md, "Pipeline timing model":
//   - Load-use hazard: 1 stall even with forwarding.
//   - mult/multu/div/divu/mul/mfhi/mflo: HI and LO are tracked as registers for hazards.
//   - syscall reads $v0 (and $a0 for services 1, 4, 11).
// structure.md: the pipeline model must not re-implement ALU semantics. This file only reasons
// about which registers and memory an instruction touches (the same sets the functional simulator
// records in the trace; tests/core/pipeline/coach.property.test.ts cross-checks them), and asks
// schedule() for the cycle counts.
//
// Why the trace: a purely static check cannot know the context after a taken branch, so every
// suggestion is confirmed on the real dynamic stream: the window around the load is scheduled
// before and after the move and the move must save at least 1 cycle and never cost one.
import { fpAccess, fpMemRole } from '../fpAccess';
import type { Program } from '../assembler';
import type { TraceEntry } from '../cpu/trace';
import { A0, HI, LO, RA, V0, type Instr, type Reg } from '../isa';
import { schedule } from './timing';
import type { Hazard, PipelineConfig } from './types';

export interface Access {
  reads: Reg[];
  writes: Reg[];
  mem: 'load' | 'store' | null;
  /** Branch, jump, jr or syscall: ends a basic block and can never be moved or moved over. */
  barrier: boolean;
}

const regs = (...rs: (Reg | undefined)[]): Reg[] => {
  const out: Reg[] = [];
  for (const r of rs) if (r !== undefined && r !== 0 && !out.includes(r)) out.push(r);
  return out;
};

/** Registers and memory an instruction touches, from the instruction alone ($zero excluded). */
export function staticAccess(i: Instr): Access {
  const { rd, rs, rt } = i;
  switch (i.op) {
    case 'add': case 'addu': case 'sub': case 'subu': case 'and': case 'or': case 'xor': case 'nor':
    case 'slt': case 'sltu':
      return { reads: regs(rs, rt), writes: regs(rd), mem: null, barrier: false };
    case 'mul':
      return { reads: regs(rs, rt), writes: regs(rd, HI, LO), mem: null, barrier: false };
    case 'sll': case 'srl': case 'sra':
      return { reads: regs(rt), writes: regs(rd), mem: null, barrier: false };
    case 'mult': case 'multu': case 'div': case 'divu':
      return { reads: regs(rs, rt), writes: [HI, LO], mem: null, barrier: false };
    case 'mfhi': return { reads: [HI], writes: regs(rd), mem: null, barrier: false };
    case 'mflo': return { reads: [LO], writes: regs(rd), mem: null, barrier: false };
    case 'addi': case 'addiu': case 'andi': case 'ori': case 'xori': case 'slti': case 'sltiu':
      return { reads: regs(rs), writes: regs(rt), mem: null, barrier: false };
    case 'lui': return { reads: [], writes: regs(rt), mem: null, barrier: false };
    case 'lw': case 'lb': case 'lbu':
      return { reads: regs(rs), writes: regs(rt), mem: 'load', barrier: false };
    case 'sw': case 'sb':
      return { reads: regs(rs, rt), writes: [], mem: 'store', barrier: false };
    case 'beq': case 'bne':
      return { reads: regs(rs, rt), writes: [], mem: null, barrier: true };
    case 'blez': case 'bgtz': case 'bltz': case 'bgez':
      return { reads: regs(rs), writes: [], mem: null, barrier: true };
    case 'j': return { reads: [], writes: [], mem: null, barrier: true };
    case 'jal': return { reads: [], writes: [RA], mem: null, barrier: true };
    case 'jr': return { reads: regs(rs), writes: [], mem: null, barrier: true };
    case 'syscall': return { reads: [V0, A0], writes: regs(V0), mem: null, barrier: true };
    case 'break': return { reads: [], writes: [], mem: null, barrier: true };
    default: {
      // v4: coprocessor 1. The same static access lists the CPU records in the trace (fpExecute.ts).
      return { ...fpAccess(i), mem: fpMemRole(i.op), barrier: i.op === 'bc1t' || i.op === 'bc1f' };
    }
  }
}

const overlaps = (a: readonly Reg[], b: readonly Reg[]): boolean => a.some((r) => b.includes(r));

/** True if `x` cannot be moved above `over` without changing what the program computes. */
export function conflicts(x: Access, over: Access): boolean {
  if (overlaps(x.reads, over.writes)) return true; // read after write
  if (overlaps(x.writes, over.reads)) return true; // write after read
  if (overlaps(x.writes, over.writes)) return true; // write after write
  // No alias analysis: a store never passes a load or store, a load never passes a store.
  if (x.mem === 'store' && over.mem !== null) return true;
  if (x.mem === 'load' && over.mem === 'store') return true;
  return false;
}

export interface Suggestion {
  /** Source line to move (1-based). */
  moveLine: number;
  /** The load's source line: the moved line goes right after it. */
  afterLine: number;
  /** The use's source line: the moved line goes right before it. */
  beforeLine: number;
  /** Cycles saved over the occurrences that were checked. */
  savedCycles: number;
  /** The moved line's source text, without comment. */
  moveText: string;
  /** One sentence naming the lines. */
  text: string;
}

const MAX_CANDIDATES = 16;
const MAX_OCCURRENCES = 50;
const WINDOW = 3;

function sourceText(program: Program, line: number): string {
  return (program.sourceLines[line - 1] ?? '').split('#')[0]!.trim();
}

/** Static candidates for the load at text index `l` (the use is `l + 1`), nearest first. */
function candidates(program: Program, l: number): number[] {
  const text = program.text;
  const load = text[l]!;
  const use = text[l + 1];
  if (use === undefined || load.line === use.line) return [];
  const loaded = staticAccess(load).writes;
  const labelAddrs = new Set(program.labels.values());
  const perLine = new Map<number, number>();
  for (const t of text) perLine.set(t.line, (perLine.get(t.line) ?? 0) + 1);
  const found: number[] = [];
  if (labelAddrs.has(use.pc) || staticAccess(use).barrier) return [];
  const over: Access[] = [staticAccess(use)];
  for (let x = l + 2; x < text.length && x < l + 2 + MAX_CANDIDATES; x++) {
    const cand = text[x]!;
    if (labelAddrs.has(cand.pc)) break; // a label starts another basic block
    const acc = staticAccess(cand);
    if (acc.barrier) break;
    const prev = text[x - 1]!;
    const lineOk =
      perLine.get(cand.line) === 1 &&
      cand.line > prev.line &&
      !overlaps(acc.reads, loaded) &&
      !over.some((o) => conflicts(acc, o)) &&
      linesBetweenAreCode(program, load.line, cand.line, perLine);
    if (lineOk) found.push(x);
    over.push(acc);
  }
  return found;
}

/** Between the two lines there may only be instruction lines, blank lines and comments. */
function linesBetweenAreCode(program: Program, from: number, to: number, perLine: ReadonlyMap<number, number>): boolean {
  for (let ln = from + 1; ln < to; ln++) {
    if (perLine.has(ln)) continue;
    if (!/^\s*(#.*)?$/.test(program.sourceLines[ln - 1] ?? '')) return false;
  }
  return true;
}

/** Re-sequenced copy of trace[lo..hi], so schedule() can run on it alone. */
function windowOf(trace: readonly TraceEntry[], lo: number, hi: number, move?: { from: number; to: number }): TraceEntry[] {
  const out = trace.slice(lo, hi + 1);
  if (move !== undefined) {
    const [x] = out.splice(move.from - lo, 1);
    out.splice(move.to - lo, 0, x!);
  }
  return out.map((e, i) => ({ ...e, seq: i }));
}

/**
 * Cycles saved by moving the entry at `k + 1 + d` to `k + 1` (right after the load at `k`), or null if
 * this occurrence does not follow the same instructions (the run ended, or took another path).
 */
function savingAt(trace: readonly TraceEntry[], program: Program, k: number, l: number, d: number, config: PipelineConfig): number | null {
  const xSeq = k + 1 + d;
  if (xSeq >= trace.length) return null;
  for (let j = 0; j <= d + 1; j++) if (trace[k + j]?.pc !== program.text[l + j]?.pc) return null;
  const lo = Math.max(0, k - WINDOW);
  const hi = Math.min(trace.length - 1, xSeq + WINDOW);
  const before = schedule(windowOf(trace, lo, hi), config).totalCycles;
  const after = schedule(windowOf(trace, lo, hi, { from: xSeq, to: k + 1 }), config).totalCycles;
  return before - after;
}

/**
 * `hazards` are the load-use hazards of one ghost group (same load line and use line), taken from a
 * run with forwarding on. Returns the nearest qualifying move, or null.
 */
export function suggestExorcism(
  program: Program,
  trace: readonly TraceEntry[],
  hazards: readonly Hazard[],
  config: PipelineConfig,
): Suggestion | null {
  if (!config.forwarding) return null;
  const first = hazards[0];
  if (first === undefined || first.kind !== 'load-use' || first.consumerSeq !== first.producerSeq + 1) return null;
  const loadPc = trace[first.producerSeq]?.pc;
  if (loadPc === undefined) return null;
  const l = (loadPc - program.textBase) / 4;
  const load = program.text[l];
  if (load === undefined || program.text[l + 1]?.pc !== trace[first.consumerSeq]?.pc) return null;
  // The load must be the last instruction of its source line, or the move would split a pseudo-instruction.
  if (program.text[l + 1]!.line === load.line) return null;
  const use = program.text[l + 1]!;
  for (const x of candidates(program, l)) {
    const d = x - (l + 1);
    let total = 0;
    let checked = 0;
    let worse = false;
    for (const hz of hazards.slice(0, MAX_OCCURRENCES)) {
      const s = savingAt(trace, program, hz.producerSeq, l, d, config);
      if (s === null) continue;
      checked += 1;
      total += s;
      if (s < 0) worse = true;
    }
    if (checked === 0 || worse || total < 1) continue;
    const cand = program.text[x]!;
    const moveText = sourceText(program, cand.line);
    return {
      moveLine: cand.line,
      afterLine: load.line,
      beforeLine: use.line,
      savedCycles: total,
      moveText,
      text: `Move line ${cand.line} (${moveText}) up between line ${load.line} and line ${use.line}: it does not depend on either, so the load-use stall goes away.`,
    };
  }
  return null;
}
