// The pipeline at one cycle (design.md section 2, "Cycle n state").
//
// Definition: the machine at cycle n is the functional machine after every instruction whose WB cycle
// is at most n has retired. mips-subset.md: "Register file writes in the first half of WB", so a value
// written in WB is visible in cycle n = WB. Memory and console effects become visible at the same
// moment (a simplification, said in the UI). Pure; it only reads a PipelineResult.
import type { Hazard, PipelineResult, RowTiming, Stage } from './types';

/** WB cycle of a row (its last cell). */
export function wbCycle(row: RowTiming): number {
  return row.cells[row.cells.length - 1]!.cycle;
}
/** Number of instructions whose WB cycle is at most `cycle`. WB cycles strictly increase, so this is a binary search. */
export function retiredBy(result: PipelineResult, cycle: number): number {
  let lo = 0;
  let hi = result.rows.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (wbCycle(result.rows[mid]!) <= cycle) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
/** Smallest cycle at which `k` instructions have retired (0 for k = 0). */
export function cycleOfRetire(result: PipelineResult, k: number): number {
  if (k <= 0) return 0;
  const row = result.rows[Math.min(k, result.rows.length) - 1];
  return row === undefined ? 0 : wbCycle(row);
}
export interface StageSlot {
  stage: Stage;
  /** Dynamic instruction index in the stage, or null for a bubble. */
  seq: number | null;
  /** The instruction is held in ID by a stall, or held in IF behind a stalled instruction. */
  stalled: boolean;
  /** IF holds a wrong-path fetch that is being flushed. */
  flushed: boolean;
}
const STAGES: readonly Stage[] = ['IF', 'ID', 'EX', 'MEM', 'WB'];
/** Which instruction is in each stage during `cycle`. */
export function stagesAt(result: PipelineResult, cycle: number): StageSlot[] {
  const slots: StageSlot[] = STAGES.map((stage) => ({ stage, seq: null, stalled: false, flushed: false }));
  const at = (s: Stage): StageSlot => slots[STAGES.indexOf(s)]!;
  // Rows that can still be in flight: not retired before this cycle.
  for (let i = retiredBy(result, cycle - 1); i < result.rows.length; i++) {
    const row = result.rows[i]!;
    const first = row.cells[0]!.cycle;
    if (first > cycle) break;
    const cell = row.cells.find((c) => c.cycle === cycle);
    if (cell === undefined) continue;
    if (cell.stage === 'flush') at('IF').flushed = true;
    else if (cell.stage === 'stall') {
      const slot = at('ID');
      slot.seq = row.seq;
      slot.stalled = true;
    } else {
      const slot = at(cell.stage);
      slot.seq = row.seq;
      // An instruction waiting in IF while an earlier one is stalled in ID shows IF as held.
      if (cell.stage === 'IF') {
        const own = row.cells.filter((c) => c.stage === 'IF').length;
        slot.stalled = own > 1;
      }
    }
  }
  return slots;
}
/** Indices of the hazards that have appeared by `cycle` (first cycle at most `cycle`). */
export function ghostsAt(result: PipelineResult, cycle: number): number[] {
  const out: number[] = [];
  result.hazards.forEach((hz: Hazard, i) => {
    if (hz.atCycle <= cycle) out.push(i);
  });
  return out;
}
