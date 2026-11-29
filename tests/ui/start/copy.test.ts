// v8 requirement 4.1: the start view in seven languages, same placeholders, glossary terms.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LANGS, placeholders, setLang } from '../../../src/ui/i18n';
import { START_COPY, START_KEYS } from '../../../src/ui/start/copy';
import { analyze } from '../../../src/ui/start/analysis';
import { compareSentence, groupSentence, resultSentence, timesSentence } from '../../../src/ui/start/view';
const START = readFileSync(resolve(__dirname, '../../../src/examples/start-loop.s'), 'utf8');
describe('START_COPY', () => {
  it('has every registered language and no others', () => {
    expect(Object.keys(START_COPY).sort()).toEqual([...LANGS].sort());
  });
  it.each(LANGS)('%s has every key with the English placeholders', (lang) => {
    const c = START_COPY[lang]!;
    expect(Object.keys(c).sort()).toEqual([...START_KEYS].sort());
    for (const k of START_KEYS) expect(placeholders(c[k]), `${lang} ${k}`).toEqual(placeholders(START_COPY['en']![k]));
  });
  it('the source file says the non-English text is machine-translated', () => {
    expect(readFileSync(resolve(__dirname, '../../../src/ui/start/copy.ts'), 'utf8')).toMatch(/machine-translated/);
  });
});
describe.each(LANGS.filter((l) => l !== 'en'))('glossary: %s', (lang) => {
  // The terms the start view uses: forwarding, stall, flush (docs/i18n/<code>.md).
  const text = readFileSync(resolve(__dirname, `../../../docs/i18n/${lang}.md`), 'utf8');
  const term = (en: string): string => new RegExp(`^\\| ${en} \\| (.+?) \\|`, 'm').exec(text)![1]!;
  it('uses the glossary words for forwarding, stall and flush', () => {
    const c = START_COPY[lang]!;
    for (const k of ['tryOff', 'tryOn', 'compare', 'forwardingIs'] as const) expect(c[k].toLowerCase(), k).toContain(term('forwarding').toLowerCase());
    expect(c.timelineNote.toLowerCase()).toContain(term('stall').toLowerCase());
    expect(c.timelineNote.toLowerCase()).toContain(term('flush').toLowerCase());
  });
});
describe.each(LANGS)('sentences: %s', (lang) => {
  it('fill every placeholder and use the simulator numbers', () => {
    setLang(lang);
    const r = analyze(START);
    if (!r.ok) throw new Error(r.message);
    const a = r.value;
    const all = [resultSentence(a, a.on), compareSentence(a.on, a.off),
      ...[...a.on.groups, ...a.off.groups].flatMap((g) => [groupSentence(g), timesSentence(g)])];
    for (const s of all) expect(s, s).not.toMatch(/\{\w+\}/);
    const digits = (s: string): string => s.replace(/[^\d]/g, ' ');
    for (const n of [a.on.cycles, a.on.ghosts, a.loops]) expect(digits(resultSentence(a, a.on))).toContain(String(n));
    for (const n of [a.on.cycles, a.off.cycles, a.on.ghosts, a.off.ghosts]) expect(digits(compareSentence(a.on, a.off))).toContain(String(n));
    setLang('en');
  });
});
