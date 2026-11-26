// Haunted Cache: a data cache model driven by the trace's memory accesses (v4 R4, design.md section 5).
//
// The cache is an overlay: it reads TraceEntry.mem and never changes registers, memory, console, the
// trace or pipeline cycles (V4-19). Pure and deterministic.
//   - Ways 1 (direct-mapped), 2 or 4; total size and block size in bytes (powers of two); LRU replacement.
//   - Write-back with write-allocate, or write-through with no-write-allocate (a write miss does not fill).
//   - Misses are classified with the three C's: compulsory (the block was never in the cache before),
//     capacity (a fully associative LRU cache with the same number of blocks also misses), else conflict.
//     The fully associative shadow cache follows the same allocation rule and runs in the same pass.
//   - AMAT = hit time + miss rate x miss penalty (cycles).
import type { TraceEntry } from '../cpu/trace';

export type Ways = 1 | 2 | 4;
export type WritePolicy = 'write-back' | 'write-through';
export type MissReason = 'compulsory' | 'capacity' | 'conflict';
export interface CacheConfig {
  ways: Ways;
  sizeBytes: number;
  blockBytes: number;
  policy: WritePolicy;
  hitTime: number;
  missPenalty: number;
}
export const DEFAULT_CACHE: CacheConfig = { ways: 1, sizeBytes: 256, blockBytes: 16, policy: 'write-back', hitTime: 1, missPenalty: 20 };
export const SIZE_CHOICES: readonly number[] = [64, 128, 256, 512, 1024, 2048, 4096];
export const BLOCK_CHOICES: readonly number[] = [4, 8, 16, 32, 64];
export const WAY_CHOICES: readonly Ways[] = [1, 2, 4];

const pow2 = (n: number): boolean => Number.isInteger(n) && n > 0 && (n & (n - 1)) === 0;
/** Null when valid, otherwise the reason (English; the UI only offers valid choices). */
export function validateCache(c: CacheConfig): string | null {
  if (!WAY_CHOICES.includes(c.ways)) return 'ways must be 1, 2 or 4';
  if (!pow2(c.sizeBytes) || c.sizeBytes < 64 || c.sizeBytes > 4096) return 'size must be a power of two from 64 to 4096 bytes';
  if (!pow2(c.blockBytes) || c.blockBytes < 4 || c.blockBytes > 64) return 'block size must be a power of two from 4 to 64 bytes';
  if (c.sizeBytes < c.ways * c.blockBytes) return 'the cache must hold at least one set';
  if (!Number.isInteger(c.hitTime) || c.hitTime < 0 || c.hitTime > 1000) return 'hit time must be 0 to 1000 cycles';
  if (!Number.isInteger(c.missPenalty) || c.missPenalty < 0 || c.missPenalty > 10000) return 'miss penalty must be 0 to 10000 cycles';
  return null;
}
export const setCount = (c: CacheConfig): number => c.sizeBytes / (c.ways * c.blockBytes);

export interface CacheEvent {
  /** Dynamic instruction index and source line. */
  seq: number;
  line: number;
  addr: number;
  write: boolean;
  hit: boolean;
  reason: MissReason | null;
  set: number;
  /** The way that was hit or filled, or null for a write-through write miss (no fill). */
  way: number | null;
  tag: number;
  /** State of that way after the access. */
  dirty: boolean;
  /** A dirty block was evicted (write-back: one memory write). */
  evictedDirty: boolean;
}
export interface Line {
  valid: boolean;
  tag: number;
  dirty: boolean;
  /** Event index of the last use, for LRU. */
  lastUse: number;
}
export interface CacheStats {
  accesses: number;
  hits: number;
  misses: number;
  compulsory: number;
  capacity: number;
  conflict: number;
  hitRate: number;
  amat: number;
  /** Write-through: every store. Write-back: dirty evictions plus dirty blocks still in the cache. */
  memoryWrites: number;
}
export interface CacheResult {
  config: CacheConfig;
  events: CacheEvent[];
  stats: CacheStats;
  /** Final contents, [set][way]. */
  sets: Line[][];
}

const emptySets = (c: CacheConfig): Line[][] =>
  Array.from({ length: setCount(c) }, () => Array.from({ length: c.ways }, () => ({ valid: false, tag: 0, dirty: false, lastUse: -1 })));

/** A fully associative LRU cache of `capacity` blocks: a recency list, most recent last. */
class Shadow {
  private readonly order = new Map<number, true>();
  constructor(private readonly capacity: number) {}
  /** Returns whether the block was present; fills it when `fill` is true. */
  access(block: number, fill: boolean): boolean {
    const present = this.order.delete(block);
    if (present || fill) {
      this.order.set(block, true);
      if (this.order.size > this.capacity) this.order.delete(this.order.keys().next().value!);
    }
    return present;
  }
}

export function simulateCache(trace: readonly TraceEntry[], config: CacheConfig): CacheResult {
  const problem = validateCache(config);
  if (problem !== null) throw new Error(`Invalid cache configuration: ${problem}`);
  const sets = emptySets(config);
  const nSets = setCount(config);
  const shadow = new Shadow(config.sizeBytes / config.blockBytes);
  // design.md section 5: compulsory = "the block was never referenced before". Every access counts as a
  // reference, hit or miss, filled or not (found by the pipeline-reviewer agent: a write-through store
  // miss does not fill, so tracking fills called later misses to that block compulsory too).
  const referenced = new Set<number>();
  const events: CacheEvent[] = [];
  const writeBack = config.policy === 'write-back';
  for (const e of trace) {
    for (const a of e.mem) {
      const block = Math.floor((a.addr >>> 0) / config.blockBytes);
      const set = block % nSets;
      const tag = Math.floor(block / nSets);
      const lines = sets[set]!;
      const fill = a.write ? writeBack : true; // no-write-allocate under write-through
      const shadowHit = shadow.access(block, fill);
      const index = events.length;
      const hitWay = lines.findIndex((l) => l.valid && l.tag === tag);
      if (hitWay >= 0) {
        const l = lines[hitWay]!;
        l.lastUse = index;
        if (a.write && writeBack) l.dirty = true;
        referenced.add(block);
        events.push({ seq: e.seq, line: e.line, addr: a.addr >>> 0, write: a.write, hit: true, reason: null, set, way: hitWay, tag, dirty: l.dirty, evictedDirty: false });
        continue;
      }
      const reason: MissReason = !referenced.has(block) ? 'compulsory' : shadowHit ? 'conflict' : 'capacity';
      referenced.add(block);
      if (!fill) {
        events.push({ seq: e.seq, line: e.line, addr: a.addr >>> 0, write: a.write, hit: false, reason, set, way: null, tag, dirty: false, evictedDirty: false });
        continue;
      }
      // Victim: the first invalid way, else the least recently used.
      let way = lines.findIndex((l) => !l.valid);
      if (way < 0) {
        way = 0;
        for (let w = 1; w < lines.length; w++) if (lines[w]!.lastUse < lines[way]!.lastUse) way = w;
      }
      const victim = lines[way]!;
      const evictedDirty = victim.valid && victim.dirty;
      const dirty = a.write && writeBack;
      lines[way] = { valid: true, tag, dirty, lastUse: index };
      events.push({ seq: e.seq, line: e.line, addr: a.addr >>> 0, write: a.write, hit: false, reason, set, way, tag, dirty, evictedDirty });
    }
  }
  return { config, events, stats: statsOf(events, config, sets), sets };
}

/** Statistics of a prefix of events; `sets` is the cache after those events (for dirty blocks left). */
export function statsOf(events: readonly CacheEvent[], config: CacheConfig, sets: readonly (readonly Line[])[]): CacheStats {
  let hits = 0;
  let compulsory = 0;
  let capacity = 0;
  let conflict = 0;
  let stores = 0;
  let dirtyEvictions = 0;
  for (const ev of events) {
    if (ev.write) stores += 1;
    if (ev.evictedDirty) dirtyEvictions += 1;
    if (ev.hit) hits += 1;
    else if (ev.reason === 'compulsory') compulsory += 1;
    else if (ev.reason === 'capacity') capacity += 1;
    else conflict += 1;
  }
  const accesses = events.length;
  const misses = accesses - hits;
  const hitRate = accesses === 0 ? 0 : hits / accesses;
  const missRate = accesses === 0 ? 0 : misses / accesses;
  const dirtyLeft = sets.reduce((n, lines) => n + lines.filter((l) => l.valid && l.dirty).length, 0);
  return {
    accesses, hits, misses, compulsory, capacity, conflict, hitRate,
    amat: config.hitTime + missRate * config.missPenalty,
    memoryWrites: config.policy === 'write-through' ? stores : dirtyEvictions + dirtyLeft,
  };
}

/** Number of events that belong to the first `k` dynamic instructions. */
export function eventsBefore(events: readonly CacheEvent[], k: number): number {
  let lo = 0;
  let hi = events.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (events[mid]!.seq < k) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
/** The cache after the first `k` instructions, rebuilt from the events (time travel, V4-22). */
export function cacheAt(result: CacheResult, k: number): { sets: Line[][]; stats: CacheStats; events: number } {
  const n = eventsBefore(result.events, k);
  const sets = emptySets(result.config);
  for (let i = 0; i < n; i++) {
    const ev = result.events[i]!;
    if (ev.way === null) continue;
    sets[ev.set]![ev.way] = { valid: true, tag: ev.tag, dirty: ev.dirty, lastUse: i };
  }
  return { sets, stats: statsOf(result.events.slice(0, n), result.config, sets), events: n };
}

export interface MissGroup {
  line: number;
  reason: MissReason;
  count: number;
  /** First miss of the group. */
  first: CacheEvent;
}
/** Misses grouped by source line and reason, in order of first occurrence (one ghost per group, with a count). */
export function groupMisses(events: readonly CacheEvent[]): MissGroup[] {
  const groups = new Map<string, MissGroup>();
  for (const ev of events) {
    if (ev.hit) continue;
    const key = `${ev.line}|${ev.reason}`;
    const g = groups.get(key);
    if (g === undefined) groups.set(key, { line: ev.line, reason: ev.reason!, count: 1, first: ev });
    else g.count += 1;
  }
  return [...groups.values()];
}
