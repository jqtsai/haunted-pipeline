// Public API of the pipeline model.
//
// structure.md: the pipeline model consumes the functional simulator's dynamic instruction
// stream; it must not re-implement ALU semantics. simulatePipeline takes only the Trace and a
// PipelineConfig, and it is pure and O(N), so the UI recomputes it on every forwarding toggle
// (R10.2) and calls it twice to show both totals (R10.4).

import type { TraceEntry } from '../cpu/trace';
import { schedule } from './timing';
import type { PipelineConfig, PipelineResult } from './types';

export * from './types';

export function simulatePipeline(trace: readonly TraceEntry[], config: PipelineConfig): PipelineResult {
  return schedule(trace, config);
}

/** Cycles per instruction; 0 for an empty trace. */
export function cpi(result: PipelineResult): number {
  return result.instructions === 0 ? 0 : result.totalCycles / result.instructions;
}
export * from './predictor';
export { suggestExorcism, staticAccess, conflicts, type Suggestion, type Access } from './coach';
