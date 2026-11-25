// V4-23 (design.md section 10): each cache level starts with correct output and too many misses, and its
// stored reference solution passes.
import { describe, expect, it } from 'vitest';
import { CACHE_CHALLENGES } from '../../src/examples/cacheChallenges';
import { evaluateCacheChallenge } from '../../src/ui/cacheChallengeCheck';

describe('cache challenge levels', () => {
  it('has 2 levels with unique ids', () => {
    expect(CACHE_CHALLENGES).toHaveLength(2);
    expect(new Set(CACHE_CHALLENGES.map((c) => c.id)).size).toBe(2);
  });
  describe.each(CACHE_CHALLENGES.map((c) => [c.id, c] as const))('%s', (_id, level) => {
    it('starts with the right output and too many misses', () => {
      const r = evaluateCacheChallenge(level, level.source);
      expect(r.output).toBe(level.expectedOutput);
      expect(r.status).toBe('slow');
      expect(r.misses!).toBeGreaterThan(level.targetMisses);
    });
    it('is solved by the stored reference', () => {
      const r = evaluateCacheChallenge(level, level.reference);
      expect(r.status).toBe('pass');
      expect(r.misses!).toBeLessThanOrEqual(level.targetMisses);
    });
  });
  it('level 1 is about capacity and level 2 about conflict misses', () => {
    const [walk, copy] = CACHE_CHALLENGES;
    expect(evaluateCacheChallenge(walk!, walk!.source).stats!.capacity).toBeGreaterThan(0);
    expect(evaluateCacheChallenge(copy!, copy!.source).stats!.conflict).toBeGreaterThan(0);
    expect(evaluateCacheChallenge(copy!, copy!.reference).stats!.conflict).toBe(0);
  });
  it('reports wrong output and assembly errors', () => {
    const level = CACHE_CHALLENGES[0]!;
    expect(evaluateCacheChallenge(level, 'li $v0, 10\nsyscall').status).toBe('wrong-output');
    expect(evaluateCacheChallenge(level, 'bogus').status).toBe('asm-error');
  });
});
