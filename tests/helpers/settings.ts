// V4-26 (design.md section 10): every pipeline property runs for each predictor and both branch-resolution
// settings. Small tables on purpose, so different branches share entries (aliasing) in generated programs.
import type { PipelineConfig, PredictorConfig } from '../../src/core/pipeline';
export const PREDICTORS: readonly { name: string; predictor: PredictorConfig }[] = [
  { name: 'none', predictor: { kind: 'none', entries: 1 } },
  { name: '1-bit x4', predictor: { kind: '1bit', entries: 4 } },
  { name: '2-bit x16', predictor: { kind: '2bit', entries: 16 } },
];
export const PIPELINE_SETTINGS: readonly { mode: PipelineConfig['branchResolution']; name: string; predictor: PredictorConfig }[] =
  (['ID', 'MEM'] as const).flatMap((mode) => PREDICTORS.map((p) => ({ mode, ...p })));
