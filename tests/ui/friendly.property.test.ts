// v6 R3, V6-6: every error of the core has a ghost line and a next step in every language, with no open placeholder.
import fc from 'fast-check';
import { afterEach, describe, expect, it } from 'vitest';
import { assemble } from '../../src/core/assembler';
import { Machine } from '../../src/core/cpu/machine';
import { CORE_MESSAGES } from '../../src/core/messages';
import { CATEGORIES, ERROR_CODES, categoryOf, friendlyOf } from '../../src/ui/friendly';
import { CATALOGS, LANGUAGES, placeholders, setLang } from '../../src/ui/i18n';
import { assembleOk } from '../helpers/run';
afterEach(() => setLang('en'));
const en = CATALOGS['en']!;
describe('V6-6 friendly errors', () => {
  it('every error code of the core maps to a category other than generic', () => {
    expect(ERROR_CODES.length).toBeGreaterThan(60);
    for (const code of ERROR_CODES) expect(categoryOf(code), code).not.toBe('generic');
    expect(categoryOf(undefined)).toBe('generic');
    expect(categoryOf('no.such.code')).toBe('generic');
  });
  it('the parts of other messages (ordinals, kinds, the line wrapper) are not treated as errors', () => {
    for (const code of Object.keys(CORE_MESSAGES)) {
      if (/^asm\.(want|ord|kind)\./.test(code) || code === 'rt.line') expect(ERROR_CODES, code).not.toContain(code);
    }
  });
  it('every category has a ghost line and a next step in every language; next steps only use {line} and {column}', () => {
    for (const lang of LANGUAGES) {
      for (const cat of CATEGORIES) {
        for (const kind of ['ghost', 'next'] as const) {
          const key = `${kind}.${cat}`;
          const text = lang.messages[key as never] as string | undefined;
          expect(text, `${lang.code} ${key}`).toBeTruthy();
          for (const p of placeholders(text!)) expect(['line', 'column'], `${lang.code} ${key}`).toContain(p);
          expect(placeholders(text!), `${lang.code} ${key}`).toEqual(placeholders(en[key]!));
        }
      }
    }
  });
  it('for any line and column, the filled text has no placeholder left, names the line, and tells what to press', () => {
    fc.assert(fc.property(fc.constantFrom(...ERROR_CODES), fc.integer({ min: 1, max: 99999 }), fc.integer({ min: 1, max: 999 }), fc.constantFrom(...LANGUAGES.map((l) => l.code)), (code, line, column, lang) => {
      setLang(lang);
      const f = friendlyOf({ code }, { line, column });
      expect(f.ghost + f.next).not.toMatch(/\{\w+\}/);
      expect(f.ghost.trim()).not.toBe('');
      expect(f.next.trim()).not.toBe('');
      if (placeholders(en[`next.${categoryOf(code)}`]!).includes('line')) expect(f.next).toContain(String(line));
    }));
  });
  it('real assembler errors from broken programs all get a specific category', () => {
    const bad = ['foo $t0', 'add $t0, $t1', 'add $t0, $t1, $zz', 'li $t0, 99999999999', 'j nowhere', 'x:\nx:\nnop', '.word', '.asciiz "abc', 'lw $t0, 4($', '.text\nadd $t0 $t1 $t2', 'sll $t0, $t1, 40', 'ori $t0, $t1, 70000', '.space -1', '@', 'l.d $f1, 0($sp)'];
    for (const src of bad) {
      const r = assemble(`.text\nmain:\n${src}\n`);
      if (r.ok) continue;
      for (const e of r.errors) expect(categoryOf(e.code), `${src} -> ${e.code}`).not.toBe('generic');
    }
  });
  it('real runtime errors get a specific category and a next step that names the line', () => {
    const progs = ['.text\nmain: li $t0, 2147483647\naddi $t0, $t0, 1', '.text\nmain: li $t0, 1\nli $t1, 0\ndiv $t2, $t0, $t1', '.text\nmain: li $t0, 1\nlw $t1, 1($t0)', '.text\nmain: li $v0, 99\nsyscall', '.text\nmain: break'];
    for (const src of progs) {
      const m = new Machine(assembleOk(src));
      m.run();
      expect(m.error, src).not.toBeNull();
      expect(categoryOf(m.error!.code), `${src} -> ${m.error!.code}`).not.toBe('generic');
      const f = friendlyOf(m.error!, { line: m.error!.line });
      expect(f.next).toContain(String(m.error!.line));
    }
  });
});
