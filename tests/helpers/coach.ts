import { simulatePipeline, suggestExorcism, type PipelineConfig, type Suggestion } from '../../src/core/pipeline';
import { groupHazards } from '../../src/ui/hazardGroups';
import { assembleOk } from './run';
import { Machine } from '../../src/core/cpu/machine';

export const ON: PipelineConfig = { forwarding: true, branchResolution: 'ID' };

/** One suggestion (or null) per load-use ghost group of the program, forwarding on. */
export function suggestionsFor(src: string, config: PipelineConfig = ON): { group: number; suggestion: Suggestion | null }[] {
  const program = assembleOk(src);
  const m = new Machine(program);
  m.run();
  const result = simulatePipeline(m.trace, config);
  return groupHazards(result.hazards)
    .filter((g) => g.first.kind === 'load-use')
    .map((g) => ({
      group: g.first.consumerLine,
      suggestion: suggestExorcism(program, m.trace, g.indices.map((i) => result.hazards[i]!), config),
    }));
}

/** Moves one source line (1-based) to directly after another. This is what a student would do by hand. */
export function moveLineAfter(src: string, moveLine: number, afterLine: number): string {
  const lines = src.split('\n');
  const [moved] = lines.splice(moveLine - 1, 1);
  const target = afterLine - 1 + (moveLine - 1 < afterLine - 1 ? 0 : 1);
  lines.splice(target, 0, moved!);
  return lines.join('\n');
}
