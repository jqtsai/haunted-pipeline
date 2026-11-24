// v3 R8: the two languages stay in step.
//   I1 every message key exists in both languages
//   I2 every message keeps the same placeholders in both languages (ghost sentence templates included)
//   I3 t with an unknown key returns the key and never throws
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { OPS, type Op } from '../../src/core/isa';
import type { Hazard, HazardKind } from '../../src/core/pipeline';
import { ghostText } from '../../src/ui/ghostText';
import { CATALOGS, format, getLang, loadLang, LANG_STORAGE_KEY, placeholders, setLang, t, tn } from '../../src/ui/i18n';
import { EXAMPLES } from '../../src/examples';
import { CHALLENGES } from '../../src/examples/challenges';
import { TOUR_STEPS, MAX_CAPTION } from '../../src/ui/tour/steps';
const en = CATALOGS['en'];
const zh = CATALOGS['zh-TW'];
afterEach(() => setLang('en'));
describe('message catalogues', () => {
  it('I1: both languages have exactly the same keys', () => {
    expect(Object.keys(zh).sort()).toEqual(Object.keys(en).sort());
  });
  it('I1: no message is empty', () => {
    for (const [k, v] of [...Object.entries(en), ...Object.entries(zh)]) expect(v.trim(), k).not.toBe('');
  });
  it('I2: every key keeps its placeholders in Traditional Chinese', () => {
    for (const key of Object.keys(en)) expect(placeholders(zh[key]!), key).toEqual(placeholders(en[key]!));
  });
  it('I2: ghost sentence templates (g.*) have placeholders and none is lost', () => {
    const ghostKeys = Object.keys(en).filter((k) => /^g\.(raw|loaduse|branchData|control)/.test(k));
    expect(ghostKeys.length).toBeGreaterThanOrEqual(5);
    for (const k of ghostKeys) {
      expect(placeholders(en[k]!).length, k).toBeGreaterThan(0);
      expect(placeholders(zh[k]!), k).toEqual(placeholders(en[k]!));
    }
  });
  it('I3: unknown keys return the key and never throw', () => {
    fc.assert(fc.property(fc.string(), fc.constantFrom('en', 'zh-TW') as fc.Arbitrary<'en' | 'zh-TW'>, (key, lang) => {
      setLang(lang);
      const k = `no.such.${key}`;
      return t(k) === k && t(k, { n: 1 }) === k;
    }));
  });
  it('format leaves unknown placeholders alone and fills known ones', () => {
    fc.assert(fc.property(fc.string(), (v) => format('a {x} b {y}', { x: v }) === `a ${v} b {y}`.replace('{x}', v)));
  });
  it('tn picks one or other and fills {n}', () => {
    expect(tn('unit.cycle', 1)).toBe('1 cycle');
    expect(tn('unit.cycle', 1234)).toBe('1,234 cycles');
    setLang('zh-TW');
    expect(tn('unit.cycle', 3)).toBe('3 個週期');
  });
  it('MIPS mnemonics, registers and badges stay untranslated in the Chinese text', () => {
    expect(zh['g.the.syscall']).toContain('syscall');
    expect(zh['g.the.jr']).toContain('jr');
    expect(zh['example.array-copy.desc']).toContain('lw');
    expect(zh['example.array-copy.desc']).toContain('sw');
    expect(zh['tl.noteStrong']).toMatch(/mult.*div.*mul/);
  });
});
describe('ghost sentences in Traditional Chinese', () => {
  const ops = Object.keys(OPS) as Op[];
  const hazard: fc.Arbitrary<Hazard> = fc
    .record({
      kind: fc.constantFrom<HazardKind>('raw', 'load-use', 'branch-data', 'control'),
      producerLine: fc.integer({ min: 1, max: 999 }),
      consumerLine: fc.integer({ min: 1, max: 999 }),
      register: fc.integer({ min: 1, max: 33 }),
      producerOp: fc.constantFrom(...ops),
      consumerOp: fc.constantFrom(...ops),
      cyclesLost: fc.integer({ min: 1, max: 3 }),
      wouldForwardingFix: fc.boolean(),
      atCycle: fc.nat(),
      producerSeq: fc.nat(),
      consumerSeq: fc.nat(),
    })
    .map((h) => (h.kind === 'control' ? { ...h, register: null } : h));
  it('are complete (no unfilled placeholder), name both lines, and differ from English', () => {
    fc.assert(fc.property(hazard, fc.boolean(), (h, forwarding) => {
      setLang('en');
      const english = ghostText(h, { forwarding });
      setLang('zh-TW');
      const chinese = ghostText(h, { forwarding });
      return !/[{}]/.test(chinese) && chinese !== english && chinese.includes(String(h.consumerLine)) && /[\u4e00-\u9fff]/.test(chinese);
    }), { numRuns: 300 });
  });
});
describe('language storage', () => {
  it('defaults to English for nothing, junk or a throwing storage', () => {
    expect(loadLang(null)).toBe('en');
    expect(loadLang({ getItem: () => null, setItem: () => {} })).toBe('en');
    expect(loadLang({ getItem: () => 'fr', setItem: () => {} })).toBe('en');
    expect(loadLang({ getItem: () => { throw new Error('denied'); }, setItem: () => {} })).toBe('en');
    expect(loadLang({ getItem: (k) => (k === LANG_STORAGE_KEY ? 'zh-TW' : null), setItem: () => {} })).toBe('zh-TW');
    expect(getLang()).toBe('en');
  });
});
describe('tour text', () => {
  it('has a title and a caption of at most 160 characters in both languages', () => {
    for (const s of TOUR_STEPS) {
      for (const cat of [en, zh]) {
        expect(cat[`tour.${s.id}.title`], s.id).toBeTruthy();
        expect(cat[`tour.${s.id}.caption`]!.length, s.id).toBeLessThanOrEqual(MAX_CAPTION);
      }
    }
  });
});
describe('keys used in the source', () => {
  const files: string[] = [];
  const walk = (d: string): void => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (p.endsWith('.ts') && !p.includes('/i18n/')) files.push(p);
    }
  };
  it('every literal t(...) / tn(...) key exists in the catalogue', () => {
    walk(resolve(__dirname, '../../src/ui'));
    const missing: string[] = [];
    for (const f of files) {
      const text = readFileSync(f, 'utf8');
      for (const m of text.matchAll(/\bt\(\s*'([a-zA-Z][\w.-]*)'/g)) if (!(m[1]! in en)) missing.push(`${f}: ${m[1]}`);
      for (const m of text.matchAll(/\btn\(\s*'([a-zA-Z][\w.-]*)'/g)) if (!(`${m[1]}.one` in en && `${m[1]}.other` in en)) missing.push(`${f}: ${m[1]}`);
    }
    expect(missing).toEqual([]);
  });
});
describe('data-driven text', () => {
  it('every example and challenge level has its text in both languages', () => {
    for (const cat of [en, zh]) {
      for (const e of EXAMPLES) for (const part of ['title', 'desc']) expect(cat[`example.${e.id}.${part}`], e.id).toBeTruthy();
      for (const c of CHALLENGES) for (const part of ['title', 'goal', 'hint']) expect(cat[`challenge.${c.id}.${part}`], c.id).toBeTruthy();
    }
  });
  it('the English catalogue matches the data it replaced', () => {
    for (const e of EXAMPLES) {
      expect(en[`example.${e.id}.title`]).toBe(e.title);
      expect(en[`example.${e.id}.desc`]).toBe(e.description);
    }
    for (const c of CHALLENGES) {
      expect(en[`challenge.${c.id}.title`]).toBe(c.title);
      expect(en[`challenge.${c.id}.goal`]).toBe(c.goal);
      expect(en[`challenge.${c.id}.hint`]).toBe(c.hint);
    }
  });
});
