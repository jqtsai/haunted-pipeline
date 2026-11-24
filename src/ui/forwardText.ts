// Text for forwarding paths on the timeline and in the SVG export (v2 R4).
// mips-subset.md, "Pipeline timing model": forwarding is EX/MEM -> EX and MEM/WB -> EX.
import { t } from './i18n';
import { registerName } from '../core/isa';
import type { TraceEntry } from '../core/cpu/trace';
import type { ForwardUse } from '../core/pipeline';

/** The distinct paths used at one cycle, e.g. "EX/MEM -> EX" or "EX/MEM -> EX, MEM/WB -> EX". */
export function forwardPathsText(uses: readonly ForwardUse[]): string {
  return [...new Set(uses.map((u) => u.path))].join(', ');
}

/** A full description for tooltips and screen readers. */
export function forwardTitle(uses: readonly ForwardUse[], trace: readonly TraceEntry[]): string {
  return uses
    .map((u) => t('tl.forwarded', { reg: registerName(u.register), line: trace[u.producerSeq]?.line ?? '?', path: u.path }))
    .join('; ');
}

/** Short visible label for a narrow cell: the stage the value came from ("MEM", "WB"). The full path is in the title and accessible name. */
export function forwardShort(uses: readonly ForwardUse[]): string {
  const from = (p: ForwardUse['path']): string => (p === 'MEM/WB -> EX' ? 'WB' : 'MEM');
  return [...new Set(uses.map((u) => from(u.path)))].join('+');
}
