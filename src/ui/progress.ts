// Challenge progress, stored in localStorage only (v2 R7). The storage object is injected so tests
// can pass a fake; every access is wrapped, because storage can be missing, full or blocked.
export interface Progress {
  done: string[];
  /** Best (lowest) cycle count per level id. */
  best: Record<string, number>;
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export const PROGRESS_KEY = 'haunted-pipeline.challenges.v1';

export const emptyProgress = (): Progress => ({ done: [], best: {} });

/** Defensive parse: anything unexpected is dropped, and unknown ids are ignored. */
export function parseProgress(raw: string | null, knownIds: readonly string[]): Progress {
  if (raw === null) return emptyProgress();
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null) return emptyProgress();
    const rec = v as { done?: unknown; best?: unknown };
    const done = Array.isArray(rec.done)
      ? [...new Set(rec.done.filter((x): x is string => typeof x === 'string' && knownIds.includes(x)))]
      : [];
    const best: Record<string, number> = {};
    if (typeof rec.best === 'object' && rec.best !== null) {
      for (const [id, n] of Object.entries(rec.best)) {
        if (knownIds.includes(id) && typeof n === 'number' && Number.isInteger(n) && n > 0) best[id] = n;
      }
    }
    return { done, best };
  } catch {
    return emptyProgress();
  }
}

export function loadProgress(storage: StorageLike | null, knownIds: readonly string[]): Progress {
  if (storage === null) return emptyProgress();
  try {
    return parseProgress(storage.getItem(PROGRESS_KEY), knownIds);
  } catch {
    return emptyProgress();
  }
}

/** Returns the new progress; saving failures are swallowed (the in-memory value is still right). */
export function recordPass(storage: StorageLike | null, current: Progress, id: string, cycles: number): Progress {
  const next: Progress = {
    done: current.done.includes(id) ? current.done : [...current.done, id],
    best: { ...current.best, [id]: Math.min(cycles, current.best[id] ?? Number.POSITIVE_INFINITY) },
  };
  try {
    storage?.setItem(PROGRESS_KEY, JSON.stringify(next));
  } catch {
    /* storage full or blocked: progress lasts until the page is closed */
  }
  return next;
}

/** The browser's localStorage, or null where it is unavailable (some privacy modes throw on access). */
export function browserStorage(): StorageLike | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}
