// Timeline paging (R11.8..R11.10, design.md §8). A full table for a long trace would have
// millions of cells, so the timeline shows 200 rows at a time and only the cycle columns those
// rows span. Pure, so it is property-tested (P22).

import type { PipelineResult, RowTiming } from '../core/pipeline';

export const PAGE_SIZE = 200;

export interface PageWindow {
  page: number;
  pageCount: number;
  /** 0-based index of the first and last row on the page (inclusive); -1 when empty. */
  firstRow: number;
  lastRow: number;
  rows: readonly RowTiming[];
  /** Cycle range spanned by the page's cells (inclusive); 0 and -1 when empty. */
  firstCycle: number;
  lastCycle: number;
}

export function pageCountOf(rowCount: number, pageSize = PAGE_SIZE): number {
  return Math.ceil(rowCount / pageSize);
}

export function pageOfRow(row: number, pageSize = PAGE_SIZE): number {
  return Math.floor(row / pageSize);
}

export function pageWindow(result: Pick<PipelineResult, 'rows'>, page: number, pageSize = PAGE_SIZE): PageWindow {
  const n = result.rows.length;
  const pageCount = pageCountOf(n, pageSize);
  if (pageCount === 0) return { page: 0, pageCount: 0, firstRow: -1, lastRow: -1, rows: [], firstCycle: 0, lastCycle: -1 };
  const p = Math.min(Math.max(0, Math.trunc(page)), pageCount - 1);
  const firstRow = p * pageSize;
  const lastRow = Math.min(n, firstRow + pageSize) - 1;
  const rows = result.rows.slice(firstRow, lastRow + 1);
  let firstCycle = Number.POSITIVE_INFINITY;
  let lastCycle = Number.NEGATIVE_INFINITY;
  for (const r of rows) {
    for (const c of r.cells) {
      if (c.cycle < firstCycle) firstCycle = c.cycle;
      if (c.cycle > lastCycle) lastCycle = c.cycle;
    }
  }
  return { page: p, pageCount, firstRow, lastRow, rows, firstCycle, lastCycle };
}
