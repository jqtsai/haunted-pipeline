// v3 R8, v5 R1.6: every registered language stays in step with English.
//   I1 every message key exists in every language (and none is empty or extra)
//   I2 every message keeps the same placeholders in every language (ghost sentence templates included)
//   I3 t with an unknown key returns the key and never throws
//   V5-1 / V5-3 / V5-4 see below
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import fc from 'fast-check';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OPS, type Op } from '../../src/core/isa';
import type { Hazard, HazardKind } from '../../src/core/pipeline';
import { ghostText } from '../../src/ui/ghostText';
import { CATALOGS, LANGUAGES, format, formatDecimal, formatNumber, formatPercent, getLang, loadLang, LANG_STORAGE_KEY, placeholders, setLang, setMissingKeyHandler, t, tn } from '../../src/ui/i18n';
import { EXAMPLES } from '../../src/examples';
import { CHALLENGES } from '../../src/examples/challenges';
import { TOUR_STEPS, MAX_CAPTION } from '../../src/ui/tour/steps';
const en = CATALOGS['en']!;
const zh = CATALOGS['zh-TW']!;
const others = LANGUAGES.filter((l) => l.code !== 'en');
/** A character of the language's own script that every ghost sentence must contain (Latin languages: none). */
const SCRIPT: Readonly<Record<string, RegExp>> = {
  'zh-TW': /[\u4e00-\u9fff]/, 'zh-CN': /[\u4e00-\u9fff]/, ja: /[\u3040-\u30ff\u4e00-\u9fff]/, ko: /[\uac00-\ud7af]/,
};
afterEach(() => { setLang('en'); setMissingKeyHandler(null); });
describe('language registry', () => {
  it('ships the seven languages: English, 繁體中文, 简体中文, 日本語, 한국어, Español, Tiếng Việt', () => {
    expect(LANGUAGES.map((l) => l.code)).toEqual(['en', 'zh-TW', 'zh-CN', 'ja', 'ko', 'es', 'vi']);
    expect(LANGUAGES.map((l) => l.nativeName)).toEqual(['English', '繁體中文', '简体中文', '日本語', '한국어', 'Español', 'Tiếng Việt']);
    expect(LANGUAGES.map((l) => l.htmlLang)).toEqual(['en', 'zh-Hant', 'zh-Hans', 'ja', 'ko', 'es', 'vi']);
  });
  it('lists English first, with unique codes and <html lang> values, each with a native name and matching tags', () => {
    expect(LANGUAGES[0]!.code).toBe('en');
    expect(new Set(LANGUAGES.map((l) => l.code)).size).toBe(LANGUAGES.length);
    for (const l of LANGUAGES) {
      expect(l.nativeName.trim(), l.code).not.toBe('');
      expect(l.htmlLang, l.code).toMatch(/^[a-z]{2,3}(-[A-Za-z0-9]+)*$/);
      expect(l.tags.length, l.code).toBeGreaterThan(0);
      for (const tag of l.tags) expect(tag, l.code).toBe(tag.toLowerCase());
      expect(() => new Intl.NumberFormat(l.locale), l.code).not.toThrow();
    }
  });
});
describe.each(others)('message catalogue: $code', (lang) => {
  const cat = lang.messages as Readonly<Record<string, string>>;
  it('V5-1 / I1: has exactly the same keys as English', () => {
    expect(Object.keys(cat).sort()).toEqual(Object.keys(en).sort());
  });
  it('I1: no message is empty', () => {
    for (const [k, v] of Object.entries(cat)) expect(v.trim(), k).not.toBe('');
  });
  it('V5-1 / I2: every key keeps its placeholders', () => {
    for (const key of Object.keys(en)) expect(placeholders(cat[key]!), key).toEqual(placeholders(en[key]!));
  });
  it('I2: ghost sentence templates (g.*) have placeholders and none is lost', () => {
    const ghostKeys = Object.keys(en).filter((k) => /^g\.(raw|loaduse|branchData|control)/.test(k));
    expect(ghostKeys.length).toBeGreaterThanOrEqual(5);
    for (const k of ghostKeys) {
      expect(placeholders(en[k]!).length, k).toBeGreaterThan(0);
      expect(placeholders(cat[k]!), k).toEqual(placeholders(en[k]!));
    }
  });
  it('is really translated: at most 8% of the messages equal the English text', () => {
    const same = Object.keys(en).filter((k) => cat[k] === en[k]);
    expect(same.length / Object.keys(en).length).toBeLessThan(0.08);
  });
  it('V5-4: mnemonics, stage names and badges that English names stay untranslated', () => {
    for (const k of ['g.the.syscall', 'g.the.jr', 'example.array-copy.desc', 'tl.noteStrong', 'tour.fp.caption', 'g.needsStore']) {
      for (const word of ['syscall', 'jr', 'lw', 'sw', 'mult', 'div', 'mul', 'l.d', 'add.d', 'EX', 'WB'] as const) {
        if (new RegExp(`(^|[^A-Za-z.])${word.replace('.', '\\.')}([^A-Za-z]|$)`).test(en[k]!)) expect(cat[k], `${k}: ${word}`).toContain(word);
      }
    }
    expect(cat['tl.noteStrong']).toMatch(/mult.*div.*mul/);
  });
  it('the native name is the select label and <html lang> is set', () => {
    expect(lang.nativeName).not.toBe('English');
    expect(lang.htmlLang).not.toBe('en');
  });
});
describe('message catalogues (general)', () => {
  it('I3: unknown keys return the key and never throw', () => {
    fc.assert(fc.property(fc.string(), fc.constantFrom(...LANGUAGES.map((l) => l.code)), (key, lang) => {
      setLang(lang);
      const k = `no.such.${key}`;
      return t(k) === k && t(k, { n: 1 }) === k;
    }));
  });
  it('format leaves unknown placeholders alone and fills known ones', () => {
    fc.assert(fc.property(fc.string(), (v) => format('a {x} b {y}', { x: v }) === `a ${v} b {y}`.replace('{x}', v)));
  });
  it('R1.2: a key missing in the current language falls back to English and is reported once', () => {
    const seen: string[] = [];
    setMissingKeyHandler((lang, key) => seen.push(`${lang}:${key}`));
    const spare = LANGUAGES.find((l) => l.code === 'zh-TW')!;
    const messages = spare.messages as Record<string, string>;
    const saved = messages['tour.done'];
    try {
      delete messages['tour.done'];
      setLang('zh-TW');
      expect(t('tour.done')).toBe(en['tour.done']);
      expect(seen).toEqual(['zh-TW:tour.done']);
    } finally {
      messages['tour.done'] = saved!;
    }
  });
  it('R1.2: the default reporter warns in a development build, once per language and key', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const messages = LANGUAGES.find((l) => l.code === 'zh-TW')!.messages as Record<string, string>;
    const saved = messages['tour.back'];
    try {
      delete messages['tour.back'];
      setLang('zh-TW');
      t('tour.back');
      t('tour.back');
      expect(warn).toHaveBeenCalledTimes(1);
      expect(String(warn.mock.calls[0]![0])).toContain('tour.back');
    } finally {
      messages['tour.back'] = saved!;
      warn.mockRestore();
    }
  });
  it('English never reports a fallback', () => {
    const seen: string[] = [];
    setMissingKeyHandler((_l, k) => seen.push(k));
    expect(t('no.such.key')).toBe('no.such.key');
    expect(seen).toEqual([]);
  });
  it('setLang ignores a code that is not registered', () => {
    setLang('xx');
    expect(getLang()).toBe('en');
  });
  it('tn picks one or other and fills {n}', () => {
    expect(tn('unit.cycle', 1)).toBe('1 cycle');
    expect(tn('unit.cycle', 1234)).toBe('1,234 cycles');
    setLang('zh-TW');
    expect(tn('unit.cycle', 3)).toBe('3 個週期');
  });
  it('V5-3: tn leaves no placeholder unfilled, in every language and for any count', () => {
    const bases = [...new Set(Object.keys(en).filter((k) => k.endsWith('.one') && k.startsWith('unit.')).map((k) => k.slice(0, -4)))];
    expect(bases.length).toBeGreaterThan(5);
    fc.assert(fc.property(fc.constantFrom(...LANGUAGES.map((l) => l.code)), fc.constantFrom(...bases), fc.oneof(fc.nat(5), fc.nat(), fc.constant(1_000_000)), (lang, base, n) => {
      setLang(lang);
      const text = tn(base, n);
      return !/[{}]/.test(text) && text.length > 0;
    }), { numRuns: 400 });
  });
  it('R1.5: numbers, decimals and percentages follow the language', () => {
    expect(formatNumber(1234567)).toBe('1,234,567');
    expect(formatDecimal(1.5, 2)).toBe('1.50');
    expect(formatPercent(0.875, 1)).toBe('87.5%');
    setLang('es');
    expect(formatNumber(1234567)).toBe('1.234.567');
    expect(formatDecimal(1.5, 2)).toBe('1,50');
    expect(formatPercent(0.875, 1)).toMatch(/^87,5\s?%$/);
    setLang('vi');
    expect(formatNumber(1234567)).toBe('1.234.567');
    expect(formatDecimal(1.5, 2)).toBe('1,50');
    setLang('ja');
    expect(tn('unit.cycle', 1)).toBe('1サイクル');
    expect(tn('unit.cycle', 1234)).toBe('1,234サイクル');
  });
  it('plural forms: English and Spanish have one and other; the others use the same text for both', () => {
    setLang('es');
    expect(tn('unit.cycle', 1)).toBe('1 ciclo');
    expect(tn('unit.cycle', 2)).toBe('2 ciclos');
    expect(tn('unit.cycle', 0)).toBe('0 ciclos');
    for (const code of ['zh-TW', 'zh-CN', 'ja', 'ko', 'vi']) {
      setLang(code);
      expect(tn('unit.cycle', 1), code).toContain('1');
      expect(CATALOGS[code]!['unit.cycle.one'], code).toBe(CATALOGS[code]!['unit.cycle.other']);
    }
  });
  it('MIPS mnemonics, registers and badges stay untranslated in the Chinese text', () => {
    expect(zh['g.the.syscall']).toContain('syscall');
    expect(zh['g.the.jr']).toContain('jr');
    expect(zh['example.array-copy.desc']).toContain('lw');
    expect(zh['example.array-copy.desc']).toContain('sw');
    expect(zh['tl.noteStrong']).toMatch(/mult.*div.*mul/);
  });
});
describe('ghost sentences in every language', () => {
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
  it.each(others.map((l) => l.code))('%s: are complete (no unfilled placeholder), name the consumer line, and differ from English', (code) => {
    fc.assert(fc.property(hazard, fc.boolean(), (h, forwarding) => {
      setLang('en');
      const english = ghostText(h, { forwarding });
      setLang(code);
      const text = ghostText(h, { forwarding });
      const script = SCRIPT[code];
      return !/[{}]/.test(text) && text !== english && text.includes(String(h.consumerLine)) && (script === undefined || script.test(text));
    }), { numRuns: 200 });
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
  it('has a title and a caption of at most 160 characters in every language', () => {
    for (const s of TOUR_STEPS) {
      for (const l of LANGUAGES) {
        const cat = l.messages as Readonly<Record<string, string>>;
        expect(cat[`tour.${s.id}.title`], `${l.code} ${s.id}`).toBeTruthy();
        expect(cat[`tour.${s.id}.caption`]!.length, `${l.code} ${s.id}`).toBeLessThanOrEqual(MAX_CAPTION);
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
  it('every example and challenge level has its text in every language', () => {
    for (const cat of LANGUAGES.map((l) => l.messages as Readonly<Record<string, string>>)) {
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
