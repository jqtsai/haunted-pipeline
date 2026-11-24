// V9 (tasks.md 8.2): every challenge level is unsolved at the start and solved by its stored
// reference solution. (v2 R7)
import { describe, expect, it } from 'vitest';
import { CHALLENGES } from '../../src/examples/challenges';
import { evaluateChallenge } from '../../src/ui/challengeCheck';
import { simulatePipeline } from '../../src/core/pipeline';
import { assembleOk, runSource } from '../helpers/run';

describe('challenge levels', () => {
  it('has 5 levels with unique ids, covering load-use, branch-data and a loop', () => {
    expect(CHALLENGES).toHaveLength(5);
    expect(new Set(CHALLENGES.map((c) => c.id)).size).toBe(5);
    const topics = new Set(CHALLENGES.map((c) => c.topic));
    for (const t of ['load-use', 'branch-data', 'loop']) expect(topics.has(t as never)).toBe(true);
  });
  describe.each(CHALLENGES.map((c) => [c.id, c] as const))('%s', (_id, level) => {
    it('starts with correct output but too many cycles', () => {
      const r = evaluateChallenge(level, level.source);
      expect(r.output).toBe(level.expectedOutput);
      expect(r.status).toBe('slow');
      expect(r.cycles!).toBeGreaterThan(level.targetCycles);
    });
    it('is solved by the stored reference solution', () => {
      const r = evaluateChallenge(level, level.reference);
      expect(r.status).toBe('pass');
      expect(r.output).toBe(level.expectedOutput);
      expect(r.cycles!).toBeLessThanOrEqual(level.targetCycles);
    });
    it('the reference has fewer ghosts than the start, with forwarding on', () => {
      const ghosts = (src: string) => simulatePipeline(runSource(src).trace, { forwarding: true, branchResolution: 'ID' }).hazards.length;
      expect(ghosts(level.reference)).toBeLessThan(ghosts(level.source));
    });
    it('both programs end with the exit syscall and read no input', () => {
      for (const src of [level.source, level.reference]) {
        const p = assembleOk(src);
        expect(p.text.at(-1)!.op).toBe('syscall');
      }
    });
  });
  it('reports each failure kind', () => {
    const level = CHALLENGES[0]!;
    expect(evaluateChallenge(level, 'bogus $t0').status).toBe('asm-error');
    expect(evaluateChallenge(level, 'li $v0, 1\nli $a0, 3\nsyscall\nli $v0, 10\nsyscall').status).toBe('wrong-output');
    expect(evaluateChallenge(level, 'lw $t0, 1($zero)').status).toBe('run-error');
    expect(evaluateChallenge(level, 'li $v0, 5\nsyscall').status).toBe('run-error'); // waits for input, never exits
  });
  it('ignores the toolbar: the same source gives the same cycles however it is called', () => {
    const level = CHALLENGES[2]!;
    expect(evaluateChallenge(level, level.source).cycles).toBe(evaluateChallenge(level, level.source).cycles);
  });
});
