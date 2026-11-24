// Types of the 5-stage pipeline model.
//
// mips-subset.md, "Pipeline timing model": stages IF, ID, EX, MEM, WB; every stall/flush records
//   a Hazard {kind, producerLine, consumerLine, register, cyclesLost, wouldForwardingFix}.
//   If a course teaches a different convention (e.g. branch resolved in MEM), make it a setting.

import type { Op, Reg } from '../isa';

export interface PipelineConfig {
  /** EX/MEM -> EX and MEM/WB -> EX forwarding. */
  forwarding: boolean;
  /** Where branches and jr are resolved. Only 'ID' (the steering default) exists in the MVP (R8.14). */
  branchResolution: 'ID';
}

export const DEFAULT_CONFIG: PipelineConfig = { forwarding: true, branchResolution: 'ID' };

export type Stage = 'IF' | 'ID' | 'EX' | 'MEM' | 'WB';
export type CellStage = Stage | 'stall' | 'flush';

export type HazardKind = 'raw' | 'load-use' | 'branch-data' | 'control';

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
}
