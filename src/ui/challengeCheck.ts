// Challenge evaluation (v2 R7). Pure: assemble, run on the functional simulator, then time the trace
// with the pipeline model. Level results always use forwarding ON and branches decided in ID,
// whatever the toolbar says, so a pass means the same thing everywhere.
import { assemble } from '../core/assembler';
import { formatRuntimeError } from '../core/cpu/errors';
import { Machine } from '../core/cpu/machine';
import { simulatePipeline, type PipelineConfig } from '../core/pipeline';
import type { Challenge } from '../examples/challenges';

export const CHALLENGE_CONFIG: PipelineConfig = { forwarding: true, branchResolution: 'ID' };

export type ChallengeStatus = 'pass' | 'slow' | 'wrong-output' | 'asm-error' | 'run-error';

export interface ChallengeResult {
  status: ChallengeStatus;
  /** Total cycles of the run; null if the program did not assemble or run to the end. */
  cycles: number | null;
  output: string;
  /** One sentence for the student. */
  message: string;
}

export function evaluateChallenge(level: Pick<Challenge, 'expectedOutput' | 'targetCycles'>, source: string): ChallengeResult {
  const asm = assemble(source);
  if (!asm.ok) {
    const e = asm.errors[0]!;
    return { status: 'asm-error', cycles: null, output: '', message: `Line ${e.line}, column ${e.column}: ${e.message}` };
  }
  const m = new Machine(asm.program);
  m.run();
  const output = m.consoleText;
  if (m.status !== 'exited') {
    const why = m.error === null ? `the program stopped with status ${m.status}` : formatRuntimeError(m.error);
    return { status: 'run-error', cycles: null, output, message: `The program did not finish: ${why}.` };
  }
  const cycles = simulatePipeline(m.trace, CHALLENGE_CONFIG).totalCycles;
  if (output !== level.expectedOutput) {
    return {
      status: 'wrong-output',
      cycles,
      output,
      message: `The program printed "${output}" but the level expects "${level.expectedOutput}". Reordering must not change the result.`,
    };
  }
  if (cycles > level.targetCycles) {
    const over = cycles - level.targetCycles;
    return {
      status: 'slow',
      cycles,
      output,
      message: `Correct output, but ${cycles} cycles is ${over} over the target of ${level.targetCycles}. Look at the ghosts that are left.`,
    };
  }
  return { status: 'pass', cycles, output, message: `Exorcised: ${cycles} cycles, target ${level.targetCycles}.` };
}
