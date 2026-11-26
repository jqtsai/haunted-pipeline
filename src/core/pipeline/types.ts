// Types of the 5-stage pipeline model.
//
// mips-subset.md, "Pipeline timing model": stages IF, ID, EX, MEM, WB; every stall/flush records
//   a Hazard {kind, producerLine, consumerLine, register, cyclesLost, wouldForwardingFix}.
//   If a course teaches a different convention (e.g. branch resolved in MEM), make it a setting.

import type { Op, Reg } from '../isa';
import type { Prediction, PredictorConfig } from './predictor';

export interface PipelineConfig {
  /** EX/MEM -> EX and MEM/WB -> EX forwarding. */
  forwarding: boolean;
  /**
   * Where conditional branches are decided. 'ID' is the steering default (1 flushed instruction,
   * branch operands read in ID). 'MEM' is the textbook alternative that mips-subset.md asks to
   * offer as a setting: 3 flushed instructions, and branch operands are read in EX like an ALU
   * instruction (no branch-data stalls beyond normal EX forwarding). j, jal and jr are not affected:
   * mips-subset.md says "j/jal/jr: resolved in ID, 1 flushed instruction".
   */
  branchResolution: 'ID' | 'MEM';
  /**
   * mips-subset.md: "With delayed branching on, a taken branch or jump flushes one instruction fewer
   * (0 when decided in ID, 2 in MEM)." The trace must come from a machine run with delayed branching on,
   * so the instruction after each transfer is its delay slot. Default false.
   */
  delayed?: boolean;
  /** v4 R5: branch predictor (design.md section 6). Default none: predict not-taken. */
  predictor?: PredictorConfig;
}

/** Instructions flushed by a taken conditional branch, by where it is decided (mips-subset.md: 1 in ID). */
export const FLUSH_PENALTY: Readonly<Record<PipelineConfig['branchResolution'], number>> = { ID: 1, MEM: 3 };
/** Flush penalty of a taken transfer: conditional branches follow the setting, j/jal/jr are always decided in ID. */
export function flushPenalty(kind: string, resolution: PipelineConfig['branchResolution']): number {
  return kind === 'branch' ? FLUSH_PENALTY[resolution] : FLUSH_PENALTY.ID;
}
export const DEFAULT_CONFIG: PipelineConfig = { forwarding: true, branchResolution: 'ID' };

export type Stage = 'IF' | 'ID' | 'EX' | 'MEM' | 'WB';
export type CellStage = Stage | 'stall' | 'flush';

/** `mispredict`: a conditional branch under a predictor went the other way than predicted (v4 R5). */
export type HazardKind = 'raw' | 'load-use' | 'branch-data' | 'control' | 'mispredict';

export interface Hazard {
  kind: HazardKind;
  producerLine: number;
  consumerLine: number;
  /** null for control hazards. May be HI (32) or LO (33). */
  register: Reg | null;
  producerOp: Op;
  consumerOp: Op;
  cyclesLost: number;
  wouldForwardingFix: boolean;
  /** First cycle where the stall or flush shows on the timeline. */
  atCycle: number;
  producerSeq: number;
  consumerSeq: number;
  /** v4: the pseudo-instruction the producer came from (e.g. "div" for MARS's zero check), if any. */
  producerPseudo?: string;
  /** v4: the pseudo-instruction the consumer came from, if any. */
  consumerPseudo?: string;
  /** v4: for a mispredict, the prediction that was wrong. */
  prediction?: Prediction;
}

export interface Cell {
  cycle: number;
  stage: CellStage;
}

/**
 * Where a forwarded value came from (mips-subset.md, "Pipeline timing model": forwarding is
 * EX/MEM -> EX and MEM/WB -> EX). `EX/MEM -> ID` is the same EX/MEM register feeding a branch
 * or jr that reads in ID.
 */
export type ForwardPath = 'EX/MEM -> EX' | 'MEM/WB -> EX' | 'EX/MEM -> ID';
/** One register value that reached the consumer through a pipeline register, not the register file. */
export interface ForwardUse {
  register: Reg;
  producerSeq: number;
  path: ForwardPath;
  /** Cycle in which the consumer reads the value (its EX cycle, or its ID cycle for `-> ID`). */
  cycle: number;
}
export interface RowTiming {
  seq: number;
  /** In cycle order, one cell per cycle at most. */
  cells: Cell[];
  /** Forwarding paths used by this instruction. Always empty with forwarding off. */
  forwards: ForwardUse[];
}

export interface PipelineResult {
  config: PipelineConfig;
  rows: RowTiming[];
  hazards: Hazard[];
  totalCycles: number;
  instructions: number;
  stallCycles: number;
  flushCycles: number;
  /** v4 R5: one entry per conditional branch when a predictor is selected, else empty. */
  predictions: Prediction[];
}
