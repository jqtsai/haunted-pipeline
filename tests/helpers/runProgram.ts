// runProgram (tasks.md 14.4): run a program through the functional simulator, then through the
// pipeline model with the given setting. Used by the P18 invariant and by task 16.6.
import type { Program } from '../../src/core/assembler';
import { Machine } from '../../src/core/cpu/machine';
import { simulatePipeline, type PipelineConfig, type PipelineResult } from '../../src/core/pipeline';
import { machineState } from './run';

export interface RunResult {
  state: ReturnType<typeof machineState>;
  trace: readonly unknown[];
  pipeline: PipelineResult | null;
}

/** Deep, plain copy so later mutation (by anyone) cannot hide in a shared reference. */
const freeze = <T>(v: T): T => structuredClone(v);

export function runProgram(program: Program, cfg: PipelineConfig | null, input: number[] = []): RunResult {
  const m = new Machine(program, { input });
  m.run();
  const before = freeze(m.trace);
  const pipeline = cfg === null ? null : simulatePipeline(m.trace, cfg);
  // The pipeline must not have changed the trace it was given.
  const after = freeze(m.trace);
  if (JSON.stringify(before) !== JSON.stringify(after)) throw new Error('simulatePipeline mutated the trace');
  return { state: machineState(m), trace: after, pipeline };
}
