// v2 R7: progress is kept in localStorage only, and a storage failure never breaks anything.
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { emptyProgress, loadProgress, parseProgress, PROGRESS_KEY, recordPass, type StorageLike } from '../../src/ui/progress';

const IDS = ['a', 'b', 'c'];
const fake = (): StorageLike & { data: Map<string, string> } => {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
};

describe('progress storage', () => {
  it('survives a reload (save, then load from the same storage)', () => {
    const s = fake();
    let p = recordPass(s, emptyProgress(), 'b', 50);
    p = recordPass(s, p, 'a', 30);
    p = recordPass(s, p, 'b', 40);
    expect(loadProgress(s, IDS)).toEqual({ done: ['b', 'a'], best: { b: 40, a: 30 } });
    expect(s.data.has(PROGRESS_KEY)).toBe(true);
  });
  it('keeps the best score when a worse one is recorded later', () => {
    const s = fake();
    const p = recordPass(s, recordPass(s, emptyProgress(), 'a', 30), 'a', 45);
    expect(p.best['a']).toBe(30);
    expect(p.done).toEqual(['a']);
  });
  it('treats corrupt data as empty progress and drops unknown ids', () => {
    for (const raw of ['{', 'null', '42', '"x"', '[]', '{"done":"a"}']) expect(parseProgress(raw, IDS)).toEqual(emptyProgress());
    expect(parseProgress('{"done":["a","zzz",3],"best":{"a":10,"zzz":5,"b":"x","c":-4}}', IDS)).toEqual({ done: ['a'], best: { a: 10 } });
  });
  it('never throws when storage is missing or throws', () => {
    const boom: StorageLike = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('full'); } };
    expect(loadProgress(boom, IDS)).toEqual(emptyProgress());
    expect(loadProgress(null, IDS)).toEqual(emptyProgress());
    expect(recordPass(boom, emptyProgress(), 'a', 9)).toEqual({ done: ['a'], best: { a: 9 } });
    expect(recordPass(null, emptyProgress(), 'a', 9)).toEqual({ done: ['a'], best: { a: 9 } });
  });
  it('parseProgress never throws and only returns known ids', () => {
    fc.assert(fc.property(fc.string(), (raw) => {
      const p = parseProgress(raw, IDS);
      expect(p.done.every((x) => IDS.includes(x))).toBe(true);
      expect(Object.keys(p.best).every((x) => IDS.includes(x))).toBe(true);
    }), { numRuns: 300 });
    fc.assert(fc.property(fc.jsonValue(), (v) => {
      const p = parseProgress(JSON.stringify(v), IDS);
      expect(p.done.every((x) => IDS.includes(x))).toBe(true);
    }), { numRuns: 300 });
  });
});
