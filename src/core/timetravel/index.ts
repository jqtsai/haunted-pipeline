// Time travel: the functional state after exactly k instructions, in any order of requests.
//
// design.md section 2: checkpoints every `interval` instructions plus deterministic replay on one
// scratch machine. A seek restores the nearest checkpoint at or before the target (or keeps going from
// where the scratch machine already is) and steps forward, so at most `interval - 1` instructions run
// per jump, and the result depends only on k (V4-1, V4-2). At most MAX_CHECKPOINTS are kept: when
// that is exceeded the interval doubles and the checkpoints off the new grid are dropped (V4-4).
import type { Checkpoint, Machine } from '../cpu/machine';

export const MAX_CHECKPOINTS = 64;
export const BASE_INTERVAL = 256;

export class TimeTravel {
  private readonly scratch: Machine;
  private readonly checkpoints = new Map<number, Checkpoint>();
  private gap = BASE_INTERVAL;
  /** Instructions run by the most recent seek (for tests and the budget property). */
  lastReplayed = 0;

  /** `source` supplies the program and the input lines; it is not changed. */
  constructor(source: Machine) {
    this.scratch = source.replica();
    this.checkpoints.set(0, this.scratch.checkpoint());
  }
  get interval(): number {
    return this.gap;
  }
  get checkpointCount(): number {
    return this.checkpoints.size;
  }
  /** Sum of non-zero memory words over all checkpoints, to bound memory use. */
  get checkpointWords(): number {
    let n = 0;
    for (const cp of this.checkpoints.values()) n += cp.mem.wordCount;
    return n;
  }
  /**
   * Positions the scratch machine after `k` instructions (fewer when the program stops sooner) and
   * returns it. The caller must only read it, and must not keep it across the next seek.
   */
  seek(k: number): Machine {
    const target = Math.max(0, Math.floor(k));
    let best = 0;
    for (const idx of this.checkpoints.keys()) if (idx <= target && idx > best) best = idx;
    const pos = this.scratch.stepCount;
    if (pos > target || best > pos) this.scratch.restore(this.checkpoints.get(best)!);
    let replayed = 0;
    while (this.scratch.stepCount < target) {
      const before = this.scratch.stepCount;
      this.scratch.step();
      if (this.scratch.stepCount === before) break; // stopped: error, limit, exit or input
      replayed += 1;
      this.maybeSave();
    }
    this.lastReplayed = replayed;
    return this.scratch;
  }
  private maybeSave(): void {
    const at = this.scratch.stepCount;
    if (at % this.gap !== 0 || this.checkpoints.has(at)) return;
    this.checkpoints.set(at, this.scratch.checkpoint());
    while (this.checkpoints.size > MAX_CHECKPOINTS) {
      this.gap *= 2;
      for (const idx of [...this.checkpoints.keys()]) if (idx % this.gap !== 0) this.checkpoints.delete(idx);
    }
  }
}
