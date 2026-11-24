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

export interface RowTiming {
  seq: number;
  /** In cycle order, one cell per cycle at most. */
  cells: Cell[];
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
