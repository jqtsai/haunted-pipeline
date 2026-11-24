// Ghost list grouping (v2 R2). Hazards with the same kind, producer line, consumer line,
// register and cycles lost become one entry with a count. Pure, so it is property-tested (V1).
// Totals and the timeline keep working per instance: a group only stores hazard indices.
import type { Hazard } from '../core/pipeline';

export interface HazardGroup {
  key: string;
  /** The first hazard of the group; its sentence stands for all of them. */
  first: Hazard;
  /** Indices into the result's hazard list, ascending. */
  indices: number[];
}

export function groupKey(h: Hazard): string {
  return `${h.kind}|${h.producerLine}|${h.consumerLine}|${h.register ?? 'none'}|${h.cyclesLost}`;
}

/** Groups in order of first occurrence. */
export function groupHazards(hazards: readonly Hazard[]): HazardGroup[] {
  const byKey = new Map<string, HazardGroup>();
  hazards.forEach((hz, i) => {
    const key = groupKey(hz);
    const g = byKey.get(key);
    if (g === undefined) byKey.set(key, { key, first: hz, indices: [i] });
    else g.indices.push(i);
  });
  return [...byKey.values()];
}
