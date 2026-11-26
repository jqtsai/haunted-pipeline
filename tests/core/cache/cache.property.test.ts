// V4-18 to V4-22 (design.md section 10): the Haunted Cache model.
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { BLOCK_CHOICES, SIZE_CHOICES, WAY_CHOICES, cacheAt, groupMisses, setCount, simulateCache, validateCache, type CacheConfig } from '../../../src/core/cache';
import type { TraceEntry } from '../../../src/core/cpu/trace';
import { Machine } from '../../../src/core/cpu/machine';
import { simulatePipeline } from '../../../src/core/pipeline';
import { arbProgram } from '../../helpers/arbProgram';
import { assembleOk, machineState } from '../../helpers/run';

const config: fc.Arbitrary<CacheConfig> = fc
  .record({
    ways: fc.constantFrom(...WAY_CHOICES),
    sizeBytes: fc.constantFrom(...SIZE_CHOICES),
    blockBytes: fc.constantFrom(...BLOCK_CHOICES),
    policy: fc.constantFrom('write-back' as const, 'write-through' as const),
    hitTime: fc.integer({ min: 0, max: 5 }),
    missPenalty: fc.integer({ min: 0, max: 200 }),
  })
  .filter((c) => validateCache(c) === null);
/** A synthetic trace of loads and stores in a small address range, so sets fill and conflict. */
const accessTrace: fc.Arbitrary<TraceEntry[]> = fc
  .array(fc.tuple(fc.integer({ min: 0, max: 511 }), fc.boolean(), fc.constantFrom(1, 4)), { maxLength: 300 })
  .map((xs) => xs.map(([w, write, size], seq): TraceEntry => {
    const addr = 0x10010000 + (size === 4 ? w * 4 : w * 4 + (seq % 4));
    return {
      seq, pc: 0x400000, line: 1 + (seq % 7), op: write ? 'sw' : 'lw', instr: { op: 'lw', pc: 0x400000, line: 1 },
      kind: write ? 'store' : 'load', reads: [], readStage: 'EX', writes: [], taken: false, mem: [{ addr, size, write }],
    };
  }));
const run = (src: string): Machine => {
  const m = new Machine(assembleOk(src));
  m.run();
  return m;
};

describe('Haunted Cache properties', () => {
  it('V4-18: hits + misses = accesses = memory accesses of the trace; one reason per miss; AMAT formula', () => {
    fc.assert(
      fc.property(accessTrace, config, (trace, c) => {
        const r = simulateCache(trace, c);
        const s = r.stats;
        expect(s.accesses).toBe(trace.reduce((n, e) => n + e.mem.length, 0));
        expect(s.hits + s.misses).toBe(s.accesses);
        expect(s.compulsory + s.capacity + s.conflict).toBe(s.misses);
        for (const ev of r.events) expect(ev.hit ? ev.reason === null : ev.reason !== null).toBe(true);
        expect(s.hitRate).toBeGreaterThanOrEqual(0);
        expect(s.hitRate).toBeLessThanOrEqual(1);
        const missRate = s.accesses === 0 ? 0 : s.misses / s.accesses;
        expect(s.amat).toBeCloseTo(c.hitTime + missRate * c.missPenalty, 10);
        for (const ev of r.events) expect(ev.set).toBeLessThan(setCount(c));
        expect(groupMisses(r.events).reduce((n, g) => n + g.count, 0)).toBe(s.misses);
      }),
      { numRuns: 400 },
    );
  });

  it('V4-19: turning the cache on or changing it never changes results, the trace or cycles', () => {
    fc.assert(
      fc.property(arbProgram({ maxItems: 25, fp: true }), fc.array(config, { minLength: 1, maxLength: 3 }), (src, configs) => {
        const plain = run(src);
        const ref = machineState(plain);
        const traceText = JSON.stringify(plain.trace);
        const cycles = simulatePipeline(plain.trace, { forwarding: true, branchResolution: 'ID' }).totalCycles;
        for (const c of configs) {
          const m = run(src);
          simulateCache(m.trace, c);
          expect(machineState(m)).toEqual(ref);
          expect(JSON.stringify(m.trace)).toBe(traceText);
          expect(simulatePipeline(m.trace, { forwarding: true, branchResolution: 'ID' }).totalCycles).toBe(cycles);
        }
      }),
      { numRuns: 120 },
    );
  });

  it('V4-20b: compulsory misses = distinct blocks for both write policies (no-write-allocate included)', () => {
    // Regression for a bug found by the pipeline-reviewer agent (docs/acceptance.md): with write-through, a
    // store miss does not fill, and later misses to the same block were wrongly called compulsory.
    fc.assert(
      fc.property(accessTrace, config, (trace, c) => {
        const blocks = new Set(trace.flatMap((e) => e.mem.map((a) => Math.floor(a.addr / c.blockBytes))));
        expect(simulateCache(trace, c).stats.compulsory).toBe(blocks.size);
      }),
      { numRuns: 400 },
    );
  });

  it('V4-20: compulsory misses = distinct blocks (write-allocate); fully associative misses fall as capacity grows; a big enough cache only has compulsory misses', () => {
    fc.assert(
      fc.property(accessTrace, fc.constantFrom(...BLOCK_CHOICES), (trace, block) => {
        const c = (ways: 1 | 2 | 4, size: number): CacheConfig => ({ ways, sizeBytes: size, blockBytes: block, policy: 'write-back', hitTime: 1, missPenalty: 10 });
        const blocks = new Set(trace.flatMap((e) => e.mem.map((a) => Math.floor(a.addr / block))));
        const base = simulateCache(trace, c(1, 256));
        expect(base.stats.compulsory).toBe(blocks.size);
        // Fully associative: ways = number of blocks.
        const fa = (size: number) => ({ ...c(4, size), ways: (size / block) as 1 | 2 | 4 });
        const sizes = SIZE_CHOICES.filter((s) => s / block <= 4 && s / block >= 1);
        let prev = Infinity;
        for (const s of sizes) {
          const r = simulateCache(trace, fa(s));
          expect(r.stats.misses).toBeLessThanOrEqual(prev);
          expect(r.stats.conflict).toBe(0); // a fully associative cache has no conflict misses
          prev = r.stats.misses;
        }
        // 4096 bytes holds every block of the 2 KB range used, so all misses are compulsory.
        const big = simulateCache(trace, c(4, 4096));
        expect(big.stats.misses).toBe(big.stats.compulsory);
      }),
      { numRuns: 300 },
    );
  });

  it('V4-21: write-through writes every store to memory; write-back never writes more blocks than there are stores', () => {
    fc.assert(
      fc.property(accessTrace, config, (trace, c) => {
        const stores = trace.reduce((n, e) => n + e.mem.filter((a) => a.write).length, 0);
        const wt = simulateCache(trace, { ...c, policy: 'write-through' });
        const wb = simulateCache(trace, { ...c, policy: 'write-back' });
        expect(wt.stats.memoryWrites).toBe(stores);
        expect(wb.stats.memoryWrites).toBeLessThanOrEqual(stores);
        // No-write-allocate: a write miss leaves the cache as it was.
        for (const ev of wt.events) if (ev.write && !ev.hit) expect(ev.way).toBeNull();
        for (const ev of wt.events) expect(ev.dirty).toBe(false);
      }),
      { numRuns: 300 },
    );
  });

  it('V4-22: the cache at instruction k, rebuilt from events, equals a fresh simulation of the first k instructions', () => {
    fc.assert(
      fc.property(accessTrace, config, fc.nat(), (trace, c, pick) => {
        const all = simulateCache(trace, c);
        const k = trace.length === 0 ? 0 : pick % (trace.length + 1);
        const fresh = simulateCache(trace.slice(0, k), c);
        const at = cacheAt(all, k);
        const strip = (sets: typeof fresh.sets) => sets.map((ls) => ls.map((l) => (l.valid ? { tag: l.tag, dirty: l.dirty } : null)));
        expect(strip(at.sets)).toEqual(strip(fresh.sets));
        expect(at.stats).toEqual(fresh.stats);
      }),
      { numRuns: 300 },
    );
  });
});

describe('Haunted Cache examples', () => {
  it('direct-mapped conflict, 2-way removes it, LRU evicts the least recently used', () => {
    const t = (addrs: number[]): TraceEntry[] => addrs.map((addr, seq) => ({
      seq, pc: 0, line: seq + 1, op: 'lw', instr: { op: 'lw', pc: 0, line: 1 }, kind: 'load', reads: [], readStage: 'EX', writes: [], taken: false, mem: [{ addr, size: 4, write: false }],
    }));
    // 64-byte cache, 16-byte blocks: 0x00 and 0x40 map to set 0 when direct-mapped (4 sets).
    const dm = simulateCache(t([0, 0x40, 0, 0x40]), { ways: 1, sizeBytes: 64, blockBytes: 16, policy: 'write-back', hitTime: 1, missPenalty: 20 });
    expect(dm.events.map((e) => e.reason)).toEqual(['compulsory', 'compulsory', 'conflict', 'conflict']);
    const two = simulateCache(t([0, 0x40, 0, 0x40]), { ways: 2, sizeBytes: 64, blockBytes: 16, policy: 'write-back', hitTime: 1, missPenalty: 20 });
    expect(two.events.map((e) => e.hit)).toEqual([false, false, true, true]);
    // 2-way, 2 sets of 16 bytes: blocks 0, 2, 4 all map to set 0; after 0, 2, 0 the LRU is 2, so 4 evicts 2.
    const lru = simulateCache(t([0, 0x20, 0, 0x40, 0x20]), { ways: 2, sizeBytes: 64, blockBytes: 16, policy: 'write-back', hitTime: 1, missPenalty: 20 });
    expect(lru.events.map((e) => e.hit)).toEqual([false, false, true, false, false]);
    expect(lru.stats.amat).toBe(1 + (4 / 5) * 20);
  });
  it('ldc1 and sdc1 are two word accesses; byte loads are one', () => {
    const m = run('.data\nd: .double 1.5\nb: .byte 7\n.text\nmain: l.d $f2, d\ns.d $f2, d\nlb $t0, b\nli $v0, 10\nsyscall');
    const mem = m.trace.flatMap((e) => e.mem);
    expect(mem).toEqual([
      { addr: 0x10010000, size: 4, write: false }, { addr: 0x10010004, size: 4, write: false },
      { addr: 0x10010000, size: 4, write: true }, { addr: 0x10010004, size: 4, write: true },
      { addr: 0x10010008, size: 1, write: false },
    ]);
  });
  it('rejects an invalid configuration', () => {
    expect(validateCache({ ways: 4, sizeBytes: 64, blockBytes: 32, policy: 'write-back', hitTime: 1, missPenalty: 1 })).toMatch(/at least one set/);
    expect(() => simulateCache([], { ways: 1, sizeBytes: 100, blockBytes: 16, policy: 'write-back', hitTime: 1, missPenalty: 1 })).toThrow(/power of two/);
  });
});
