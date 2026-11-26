// Closed-form scheduler for the classic 5-stage pipeline (design.md §6).
//
// structure.md: the pipeline model consumes the functional simulator's dynamic instruction
//   stream; it must not re-implement ALU semantics. This file sees only TraceEntry metadata.
// mips-subset.md, "Pipeline timing model":
//   - Stages IF, ID, EX, MEM, WB; one instruction issued per cycle when no hazard.
//   - Register file writes in the first half of WB and reads in the second half of ID.
//   - Forwarding (toggle): EX/MEM -> EX and MEM/WB -> EX.
//   - Load-use hazard: 1 stall even with forwarding.
//   - Without forwarding: a dependent instruction waits until the producer reaches WB (up to 2 stalls).
//   - Branches (beq/bne/blez/bgtz/bltz/bgez and expanded pseudo-branches): resolved in ID,
//     predict not-taken, 1 flushed instruction if taken. A branch that depends on the immediately
//     preceding ALU result stalls 1 cycle; on a preceding load, 2 cycles.
//   - j/jal/jr: resolved in ID, 1 flushed instruction.
//   - If the course resolves branches in MEM, that is a setting (branchResolution 'MEM'): a taken
//     conditional branch flushes 3 instructions and reads its operands in EX, so it gets no
//     branch-data stalls beyond the normal EX forwarding rules. The setting applies to conditional
//     branches only: j, jal and jr stay resolved in ID (1 flushed instruction, jr reads in ID), as the
//     steering rule above says, whatever the setting.
//   - mult/multu/div/divu/mul/mfhi/mflo: single-cycle in EX; HI and LO are tracked as registers.
//   - syscall reads $v0 (and $a0 for 1, 4, 11) in EX, like an ALU instruction.
//   - With delayed branching on, a taken branch or jump flushes one instruction fewer (0 when decided in ID,
//     2 in MEM; jumps are always decided in ID, so 0). The delay slot (the next trace entry) always runs; the flush, if any, comes after it.
//   - v4 R5 (design.md section 6): with a branch predictor, a conditional branch flushes only when it is
//     mispredicted (either direction); a correctly predicted taken branch costs nothing (the target is
//     assumed available). j, jal and jr always flush. With predictor none, the steering rule above holds.
//
// Notation: id[i] is the last cycle instruction i spends in ID. It is in EX at id+1, MEM at id+2,
// WB at id+3. base[i] is the earliest cycle i could be in ID with no data hazard.

import type { Reg } from '../isa';
import type { TraceEntry } from '../cpu/trace';
import { controlHazard, stallHazard } from './hazards';
import { PredictorTable, type Prediction } from './predictor';
import { flushPenalty, type Cell, type ForwardUse, type Hazard, type PipelineConfig, type PipelineResult, type RowTiming } from './types';

const isTransfer = (e: TraceEntry): boolean => e.kind === 'branch' || e.kind === 'jump' || e.kind === 'jr';

/** Earliest cycle the consumer may be in ID, given the producer's ID cycle (design.md §6 table). */
export function readyCycle(producer: TraceEntry, producerId: number, consumerStage: 'EX' | 'ID', forwarding: boolean): number {
  if (!forwarding) return producerId + 3; // consumer's ID may share the producer's WB cycle
  const load = producer.kind === 'load';
  if (consumerStage === 'EX') return producerId + (load ? 2 : 1);
  return producerId + (load ? 3 : 2);
}

export function schedule(trace: readonly TraceEntry[], config: PipelineConfig): PipelineResult {
  const n = trace.length;
  const id: number[] = new Array<number>(n);
  const base: number[] = new Array<number>(n);
  const flushAfter: boolean[] = new Array<boolean>(n).fill(false);
  const lastWriter = new Map<Reg, number>();
  const hazards: Hazard[] = [];
  const rows: RowTiming[] = [];
  let stallCycles = 0;
  let flushCycles = 0;
  const delayed = config.delayed === true;
  const predictor = config.predictor !== undefined && config.predictor.kind !== 'none' ? new PredictorTable(config.predictor) : null;
  const predictions: Prediction[] = [];
  /** For each conditional branch under a predictor (by trace index), its prediction. */
  const verdict = new Map<number, Prediction>();

  for (let i = 0; i < n; i++) {
    const e = trace[i]!;
    // The transfer whose flush lands before `e`: the previous entry, or with delayed branching the one
    // before the delay slot.
    if (predictor !== null && e.kind === 'branch') {
      const p = predictor.predictAndUpdate(e.seq, e.pc, e.line, e.taken);
      predictions.push(p);
      verdict.set(i, p);
    }
    const back = delayed ? 2 : 1;
    const transfer = i >= back ? trace[i - back]! : undefined;
    const predicted = verdict.get(i - back);
    const flushes = transfer !== undefined && isTransfer(transfer) && (predicted !== undefined ? predicted.mispredicted : transfer.taken);
    // Conditional branches follow the setting; j, jal and jr always cost the ID penalty.
    const penalty = transfer === undefined ? 0 : flushPenalty(transfer.kind, config.branchResolution) - (delayed ? 1 : 0);
    const flushed = penalty > 0 && flushes;
    if (flushed) {
      flushAfter[i - 1] = true;
      flushCycles += penalty;
      hazards.push(controlHazard(transfer!, e, id[i - 1]!, penalty, predicted));
    }
    base[i] = i === 0 ? 2 : id[i - 1]! + 1 + (flushed ? penalty : 0);
    // Where this instruction reads its registers: a conditional branch reads in EX when decided in MEM.
    // jr is always resolved in ID, so it keeps reading in ID (mips-subset.md: "j/jal/jr: resolved in ID").
    const stage = config.branchResolution === 'MEM' && e.kind === 'branch' ? 'EX' : e.readStage;

    // The register whose value arrives last sets the stall; ties go to the first in `reads`.
    let start = base[i]!;
    let cause: { reg: Reg; producer: number } | null = null;
    for (const r of e.reads) {
      const p = lastWriter.get(r);
      if (p === undefined) continue;
      const ready = readyCycle(trace[p]!, id[p]!, stage, config.forwarding);
      if (ready > start) {
        start = ready;
        cause = { reg: r, producer: p };
      }
    }
    id[i] = start;
    const stalls = start - base[i]!;
    if (cause !== null) {
      stallCycles += stalls;
      const producer = trace[cause.producer]!;
      const fixable = !config.forwarding && readyCycle(producer, id[cause.producer]!, stage, true) <= base[i]!;
      hazards.push(stallHazard(producer, e, cause.reg, stalls, base[i]!, fixable, stage));
    }
    // Forwarding paths: a value is forwarded when the consumer reads it before the producer's
    // WB cycle (the register file is only read correctly from the producer's WB cycle on).
    const forwards: ForwardUse[] = [];
    if (config.forwarding) {
      for (const r of e.reads) {
        const p = lastWriter.get(r);
        if (p === undefined || id[i]! >= id[p]! + 3) continue;
        const at = stage === 'EX' ? id[i]! + 1 : id[i]!;
        const path = at === id[p]! + 2 ? (stage === 'EX' ? 'EX/MEM -> EX' : 'EX/MEM -> ID') : 'MEM/WB -> EX';
        forwards.push({ register: r, producerSeq: p, path, cycle: at });
      }
    }
    for (const w of e.writes) lastWriter.set(w, i);

    // Cells: held in IF until base-1, 'stall' in ID until id-1, then ID, EX, MEM, WB.
    const cells: Cell[] = [];
    let ifFirst: number;
    if (i === 0) ifFirst = 1;
    else if (flushed) {
      ifFirst = id[i - 1]! + penalty;
      // The wrong-path fetches this slot lost: one flush cell per flushed instruction.
      for (let c = id[i - 1]!; c < ifFirst; c++) cells.push({ cycle: c, stage: 'flush' });
    } else ifFirst = base[i - 1]!;
    for (let c = ifFirst; c < base[i]!; c++) cells.push({ cycle: c, stage: 'IF' });
    for (let c = base[i]!; c < id[i]!; c++) cells.push({ cycle: c, stage: 'stall' });
    cells.push(
      { cycle: id[i]!, stage: 'ID' },
      { cycle: id[i]! + 1, stage: 'EX' },
      { cycle: id[i]! + 2, stage: 'MEM' },
      { cycle: id[i]! + 3, stage: 'WB' },
    );
    rows.push({ seq: e.seq, cells, forwards });
  }

  return {
    config,
    rows,
    hazards,
    totalCycles: n === 0 ? 0 : id[n - 1]! + 3,
    instructions: n,
    stallCycles,
    flushCycles,
    predictions,
  };
}
