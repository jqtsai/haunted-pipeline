// Exact cache counts for small hand-checked traces (v4 R7: mutation testing showed write-back counts,
// validation boundaries, the shadow cache's capacity and the tag value were only bounded, not pinned).
// design.md section 5.
import { describe, expect, it } from 'vitest';
import { DEFAULT_CACHE, cacheAt, groupMisses, simulateCache, validateCache, type CacheConfig } from '../../../src/core/cache';
import type { TraceEntry } from '../../../src/core/cpu/trace';

const T = (accesses: [number, boolean][]): TraceEntry[] => accesses.map(([addr, write], seq) => ({
  seq, pc: 0, line: 10 + seq, op: write ? 'sw' : 'lw', instr: { op: 'lw', pc: 0, line: 1 }, kind: write ? 'store' : 'load',
  reads: [], readStage: 'EX', writes: [], taken: false, mem: [{ addr, size: 4, write }],
}));
const C = (p: Partial<CacheConfig>): CacheConfig => ({ ways: 1, sizeBytes: 64, blockBytes: 16, policy: 'write-back', hitTime: 1, missPenalty: 10, ...p });

describe('cache, exact values', () => {
  it('write-back: dirty blocks are written once when evicted and once if still dirty at the end', () => {
    // direct-mapped, 4 sets of 16 bytes: 0x00 and 0x40 share set 0.
    const r = simulateCache(T([[0x00, true], [0x00, true], [0x40, false], [0x00, false], [0x10, true]]), C({}));
    expect(r.events.map((e) => [e.hit, e.evictedDirty, e.dirty])).toEqual([
      [false, false, true], [true, false, true], [false, true, false], [false, false, false], [false, false, true],
    ]);
    // 1 dirty eviction (0x00 by 0x40) + 1 dirty block left (0x10).
    expect(r.stats.memoryWrites).toBe(2);
    expect(r.stats).toMatchObject({ accesses: 5, hits: 1, misses: 4, compulsory: 3, conflict: 1, capacity: 0 });
    expect(r.stats.hitRate).toBe(0.2);
    expect(r.stats.amat).toBe(1 + 0.8 * 10);
    expect(r.sets[0]![0]).toEqual({ valid: true, tag: 0, dirty: false, lastUse: 3 });
    expect(r.sets[1]![0]).toMatchObject({ valid: true, tag: 0, dirty: true });
  });
  it('tags are block / sets; sets are block mod sets', () => {
    const r = simulateCache(T([[0x1234, false]]), C({ ways: 2, sizeBytes: 128 })); // 4 sets of 2 ways, block 0x123
    expect(r.events[0]).toMatchObject({ set: 0x123 % 4, tag: Math.floor(0x123 / 4), way: 0 });
    const e = simulateCache([], DEFAULT_CACHE);
    expect(e.stats).toEqual({ accesses: 0, hits: 0, misses: 0, compulsory: 0, capacity: 0, conflict: 0, hitRate: 0, amat: 1, memoryWrites: 0 });
  });
  it('capacity: a fully associative cache of 4 blocks holds exactly 4', () => {
    const fa = C({ ways: 4, sizeBytes: 64 });
    const fits = simulateCache(T([[0, false], [16, false], [32, false], [48, false], [0, false]]), fa);
    expect(fits.events.at(-1)!.hit).toBe(true);
    const over = simulateCache(T([[0, false], [16, false], [32, false], [48, false], [64, false], [0, false]]), fa);
    expect(over.events.at(-1)).toMatchObject({ hit: false, reason: 'capacity' });
    // 2-way with 2 sets: 0, 32, 64 share set 0; the shadow (4 blocks) still holds 0, so it is a conflict miss.
    const two = simulateCache(T([[0, false], [32, false], [64, false], [0, false]]), C({ ways: 2 }));
    expect(two.events.at(-1)).toMatchObject({ hit: false, reason: 'conflict' });
    // LRU picks the least recently used way, not the first one, even when lastUse ties are impossible.
    const lru = simulateCache(T([[0, false], [32, false], [32, false], [64, false], [32, false]]), C({ ways: 2 }));
    expect(lru.events.at(-1)!.hit).toBe(true);
  });
  it('write-through keeps every line clean and writes every store', () => {
    const r = simulateCache(T([[0, false], [0, true], [64, true], [0, true]]), C({ policy: 'write-through' }));
    expect(r.events.map((e) => [e.hit, e.way])).toEqual([[false, 0], [true, 0], [false, null], [true, 0]]);
    expect(r.stats.memoryWrites).toBe(3);
    expect(r.sets[0]![0]!.dirty).toBe(false);
  });
  it('validation boundaries', () => {
    const ok = (p: Partial<CacheConfig>) => validateCache(C(p));
    expect([ok({ sizeBytes: 64 }), ok({ sizeBytes: 4096 }), ok({ blockBytes: 4 }), ok({ blockBytes: 64, ways: 1 }), ok({ hitTime: 0 }), ok({ hitTime: 1000 }), ok({ missPenalty: 0 }), ok({ missPenalty: 10000 })])
      .toEqual([null, null, null, null, null, null, null, null]);
    expect(ok({ sizeBytes: 32 })).toMatch(/size/);
    expect(ok({ sizeBytes: 8192 })).toMatch(/size/);
    expect(ok({ sizeBytes: 96 })).toMatch(/size/);
    expect(ok({ blockBytes: 2 })).toMatch(/block/);
    expect(ok({ blockBytes: 128, sizeBytes: 4096 })).toMatch(/block/);
    expect(ok({ blockBytes: 12 })).toMatch(/block/);
    expect(ok({ ways: 3 as 1 })).toMatch(/ways/);
    expect(ok({ hitTime: -1 })).toMatch(/hit time/);
    expect(ok({ hitTime: 1001 })).toMatch(/hit time/);
    expect(ok({ hitTime: 1.5 })).toMatch(/hit time/);
    expect(ok({ missPenalty: -1 })).toMatch(/miss penalty/);
    expect(ok({ missPenalty: 10001 })).toMatch(/miss penalty/);
    expect(ok({ missPenalty: 2.5 })).toMatch(/miss penalty/);
    expect(DEFAULT_CACHE).toEqual({ ways: 1, sizeBytes: 256, blockBytes: 16, policy: 'write-back', hitTime: 1, missPenalty: 20 });
  });
  it('cacheAt skips write-through write misses; groups key on line and reason', () => {
    const r = simulateCache(T([[0, true], [0, false]]), C({ policy: 'write-through' }));
    const at = cacheAt(r, 1);
    expect(at.sets[0]![0]!.valid).toBe(false);
    expect(at.events).toBe(1);
    const g = groupMisses(simulateCache(T([[0, false], [64, false], [0, false], [64, false]]), C({})).events);
    expect(g.map((x) => [x.line, x.reason, x.count])).toEqual([[10, 'compulsory', 1], [11, 'compulsory', 1], [12, 'conflict', 1], [13, 'conflict', 1]]);
  });
});
