// Branch predictors (v4 R5, design.md section 6). Pure.
//
// The steering default is "predict not-taken" (mips-subset.md); a predictor is an optional model:
//   - none: predict not-taken, exactly the v3 behaviour (V4-25).
//   - 1bit: one bit per entry, the last outcome; starts at not-taken.
//   - 2bit: a saturating counter 0..3 (0 strongly not-taken, 1 weakly not-taken, 2 weakly taken,
//     3 strongly taken); predicts taken when >= 2; starts at weakly not-taken (1).
// The table has 1 to 1024 entries (a power of two), indexed by (pc >> 2) mod entries. Branches update it
// in program order. Only conditional branches are predicted; j, jal and jr always flush.
export type PredictorKind = 'none' | '1bit' | '2bit';
export interface PredictorConfig {
  kind: PredictorKind;
  entries: number;
}
export const NO_PREDICTOR: PredictorConfig = { kind: 'none', entries: 1 };
export const ENTRY_CHOICES: readonly number[] = [1, 2, 4, 8, 16, 32, 64, 128, 256, 512, 1024];
export const isValidEntries = (n: number): boolean => Number.isInteger(n) && n >= 1 && n <= 1024 && (n & (n - 1)) === 0;
export const initialState = (kind: PredictorKind): number => (kind === '2bit' ? 1 : 0);
export const predictsTaken = (kind: PredictorKind, state: number): boolean => (kind === '2bit' ? state >= 2 : kind === '1bit' ? state === 1 : false);
/** The state after an outcome (the reference transition table is in tests/core/pipeline/predictor.property.test.ts). */
export function nextState(kind: PredictorKind, state: number, taken: boolean): number {
  if (kind === '1bit') return taken ? 1 : 0;
  if (kind === '2bit') return taken ? Math.min(3, state + 1) : Math.max(0, state - 1);
  return 0;
}
export const indexOf = (config: PredictorConfig, pc: number): number => ((pc >>> 2) % config.entries) >>> 0;

export interface Prediction {
  kind: PredictorKind;
  seq: number;
  pc: number;
  line: number;
  index: number;
  before: number;
  predicted: boolean;
  taken: boolean;
  mispredicted: boolean;
  after: number;
}
/** A table that is updated in program order. Entries that were never used are not stored. */
export class PredictorTable {
  private readonly states = new Map<number, number>();
  constructor(readonly config: PredictorConfig) {
    if (!isValidEntries(config.entries)) throw new Error('predictor table size must be a power of two from 1 to 1024');
  }
  predictAndUpdate(seq: number, pc: number, line: number, taken: boolean): Prediction {
    const index = indexOf(this.config, pc);
    const before = this.states.get(index) ?? initialState(this.config.kind);
    const predicted = predictsTaken(this.config.kind, before);
    const after = nextState(this.config.kind, before, taken);
    this.states.set(index, after);
    return { kind: this.config.kind, seq, pc, line, index, before, predicted, taken, mispredicted: predicted !== taken, after };
  }
}
/** The table after the first `k` predictions (time travel): entry -> state, only for used entries. */
export function tableAt(predictions: readonly Prediction[], k: number): Map<number, number> {
  const out = new Map<number, number>();
  for (let i = 0; i < Math.min(k, predictions.length); i++) out.set(predictions[i]!.index, predictions[i]!.after);
  return out;
}
