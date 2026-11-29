// Start view analysis (v8). DOM-free: runs the real assembler, functional simulator and pipeline model
// on a program and returns every number and ghost group the start view shows. Nothing here is hard-coded
// except the choice of how many ghost groups to name. Rules used: mips-subset.md "Pipeline timing model"
// (the pipeline consumes the functional trace; forwarding on and off give the same program results).
import { assemble, type Program } from '../../core/assembler';
import { Machine } from '../../core/cpu/machine';
import type { TraceEntry } from '../../core/cpu/trace';
import { simulatePipeline, type HazardKind, type PipelineResult } from '../../core/pipeline';
import { groupHazards } from '../hazardGroups';
export const GROUPS_SHOWN = 2;
export interface GhostGroup {
  kind: HazardKind;
  producerLine: number;
  consumerLine: number;
  /** Register id of the value waited for, or null for a flush. */
  register: number | null;
  /** The real instructions involved, e.g. slt and beq inside one ble. */
  producerOp: string;
  consumerOp: string;
  /** The pseudo-instruction the consumer came from (e.g. "ble"), if any. */
  pseudo: string | null;
  /** How many times this ghost appeared in the run. */
  count: number;
  /** Cycles lost in total by this group. */
  lost: number;
}
export interface Setting {
  result: PipelineResult;
  cycles: number;
  ghosts: number;
  /** The biggest groups by cycles lost, ties by first appearance. */
  groups: GhostGroup[];
}
export interface StartAnalysis {
  program: Program;
  trace: readonly TraceEntry[];
  instructions: number;
  /** Times the loop body ran: taken backward branches plus the first pass. */
  loops: number;
  on: Setting;
  off: Setting;
  /** Rows of the first loop pass in `result.rows` (plus the row after it, where its flush shows). */
  pass: { from: number; to: number };
}
export type AnalysisResult = { ok: true; value: StartAnalysis } | { ok: false; message: string };
function setting(trace: readonly TraceEntry[], forwarding: boolean): Setting {
  const result = simulatePipeline(trace, { forwarding, branchResolution: 'ID' });
  const groups = groupHazards(result.hazards)
    .map((g, order) => ({ order, g }))
    .map(({ order, g }) => ({
      order,
      group: {
        kind: g.first.kind,
        producerLine: g.first.producerLine,
        consumerLine: g.first.consumerLine,
        register: g.first.register,
        producerOp: g.first.producerOp,
        consumerOp: g.first.consumerOp,
        pseudo: g.first.consumerPseudo ?? null,
        count: g.indices.length,
        lost: g.indices.reduce((sum, i) => sum + result.hazards[i]!.cyclesLost, 0),
      } satisfies GhostGroup,
    }))
    .sort((a, b) => b.group.lost - a.group.lost || a.order - b.order)
    .slice(0, GROUPS_SHOWN)
    .map((x) => x.group);
  return { result, cycles: result.totalCycles, ghosts: result.hazards.length, groups };
}
/** Rows [start, end] of the first backward taken branch's loop, then one more row; else the first rows. */
export function firstPass(trace: readonly TraceEntry[]): { from: number; to: number } {
  for (let i = 0; i + 1 < trace.length; i++) {
    const e = trace[i]!;
    const next = trace[i + 1]!;
    if (e.kind === 'branch' && e.taken && next.pc < e.pc) {
      const from = trace.findIndex((x) => x.pc === next.pc);
      return { from, to: i + 1 };
    }
  }
  return { from: 0, to: Math.min(trace.length, 8) - 1 };
}
export function analyze(source: string): AnalysisResult {
  const asm = assemble(source);
  if (!asm.ok) return { ok: false, message: asm.errors[0]?.code ?? '' };
  const machine = new Machine(asm.program, { delayedBranching: false });
  const outcome = machine.run(100_000);
  if (outcome.status !== 'exited') return { ok: false, message: outcome.error?.code ?? outcome.status };
  const trace = machine.trace;
  // Loop passes: every taken backward branch starts another pass. A pseudo-instruction such as ble is
  // several trace entries, so counting executions per line would count it twice.
  let loops = 1;
  trace.forEach((e, i) => {
    const next = trace[i + 1];
    if (e.kind === 'branch' && e.taken && next !== undefined && next.pc < e.pc) loops++;
  });
  return {
    ok: true,
    value: {
      program: asm.program,
      trace,
      instructions: trace.length,
      loops,
      on: setting(trace, true),
      off: setting(trace, false),
      pass: firstPass(trace),
    },
  };
}
