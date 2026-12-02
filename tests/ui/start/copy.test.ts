// v8 requirement 4.1 and v9 requirements 3 and 6: the start view in seven languages, same placeholders, the
// glossary word for "ghost", and every count sentence for n = 1 and n = 2.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { format, LANGS, placeholders, setLang } from '../../../src/ui/i18n';
import { START_COPY, START_KEYS, type StartKey } from '../../../src/ui/start/copy';
import { analyze } from '../../../src/ui/start/analysis';
import { compareSentence, groupSentence, movedSentences, plainResult, resultSentence, ticks, timesSentence } from '../../../src/ui/start/view';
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
  it('the closing note says what the page does and compares with nobody (English and Traditional Chinese as written)', () => {
    expect(START_COPY['en']!.openNote).toBe('Paste your own program. It names the line that waits and what it waits for. When it finds a line worth moving, it says so.');
    expect(START_COPY['zh-TW']!.openNote).toBe('貼上你自己的程式：它會告訴你哪一行在等、在等什麼；找得到值得移動的行，也會說。');
    expect(START_COPY['zh-TW']!['wait.load']).toBe('第 {c} 行要用的值，第 {p} 行還在從記憶體拿，所以要等 {ticks}。');
  });
  it.each(LANGS)('%s: the tour stops mention no forwarding switch and no "8 lines"', (lang) => {
    const c = START_COPY[lang]!;
    const en = START_COPY['en']!;
    for (const id of ['start-line', 'start-run', 'start-ghosts', 'start-move', 'start-open']) {
      const caption = c[`tour.${id}.caption` as StartKey];
      expect(caption, `${lang} ${id}`).not.toMatch(/\b8\b|８/);
      expect(en[`tour.${id}.caption` as StartKey]).not.toMatch(/forwarding/i);
    }
  });
});
// v8 checked that the timeline note and the forwarding buttons used the glossary words for stall, flush and
// forwarding. The plain page has no forwarding switch and its note says "ghost" and "tick", so the check moved to the
// word it does use: the language's word for "ghost" is the one the ghost tag shows, and the ghost line defines it.
describe.each(LANGS.filter((l) => l !== 'en'))('glossary: %s', (lang) => {
  const text = readFileSync(resolve(__dirname, `../../../docs/i18n/${lang}.md`), 'utf8');
  const term = (en: string): string => new RegExp(`^\\| ${en} \\| (.+?) \\|`, 'm').exec(text)![1]!;
  it('the ghost tag uses the glossary word for "ghost" (zh-TW: 鬼 on the start view only), and the ghost line defines it', () => {
    const c = START_COPY[lang]!;
    const word = c.ghostTag.replace('{n}', '').trim();
    expect(word).toBe(lang === 'zh-TW' ? '鬼' : term('ghost'));
    for (const k of ['ghostIntro', 'timelineNote', 'plain.lost.one', 'plain.lost.other', 'fix.done.one', 'fix.done.other'] as const) {
      expect(c[k].toLowerCase(), k).toContain(word.toLowerCase());
    }
  });
});
describe.each(LANGS)('sentences: %s', (lang) => {
  it('the v8 helpers still fill every placeholder and use the simulator numbers', () => {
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
  // v9 requirement 6: the sentence is chosen by the count, not the plural category (zh, ja, ko and vi have one).
  it.each([1, 2])('n = %i: every count sentence uses the template for its count and fills it', (n) => {
    setLang(lang);
    const c = START_COPY[lang]!;
    const k = n === 1 ? 'one' : 'other';
    const tick = format(c[`tick.${k}` as StartKey], { n: String(n) });
    expect(ticks(n)).toBe(tick);
    // The result: n ticks wasted.
    const result = plainResult({ ideal: 11, on: { cycles: 11 + n, ghosts: n } }, 7);
    expect(result).toContain(format(c[`plain.lost.${k}` as StartKey], { lost: tick }));
    // After the move: all n ghosts gone, and n ticks used.
    const [done, used] = movedSentences({ cycles: 11 + n, ghosts: n }, { cycles: 11, ghosts: 0 });
    expect(done).toBe(format(c[`fix.done.${k}` as StartKey], { from: ticks(11 + n), to: '11', lost: ticks(0) }));
    expect(used).toBe(c[`fix.used.${k}` as StartKey]);
    // After a move that leaves n ghosts.
    const [left] = movedSentences({ cycles: 12 + n, ghosts: n + 1 }, { cycles: 11 + n, ghosts: n });
    expect(left).toBe(format(c['fix.left'], { from: ticks(12 + n), to: String(11 + n), lost: tick }));
    for (const s of [tick, result, done, used, left]) expect(s, s).not.toMatch(/\{\w+\}/);
    setLang('en');
  });
});
describe('the sentences a reader sees for 1 and for 2', () => {
  const at = (lang: (typeof LANGS)[number], n: number) => {
    setLang(lang);
    const out = [plainResult({ ideal: 11, on: { cycles: 11 + n, ghosts: n } }, 7), ...movedSentences({ cycles: 11 + n, ghosts: n }, { cycles: 11, ghosts: 0 })];
    setLang('en');
    return out;
  };
  it('English', () => {
    expect(at('en', 1)).toEqual(['7 lines. With no waiting it takes 11 ticks (engineers say cycle). This program took 12 ticks. 1 tick was wasted: that is the ghost.',
      '12 ticks became 11. The ghost is gone.', 'The line you moved did not need the value, so it used the tick that was wasted.']);
    expect(at('en', 2)).toEqual(['7 lines. With no waiting it takes 11 ticks (engineers say cycle). This program took 13 ticks. 2 ticks were wasted: those are ghosts.',
      '13 ticks became 11. The ghosts are gone.', 'The line you moved did not need the value, so it used the ticks that were wasted.']);
  });
  it('Traditional Chinese: one wasted tick is never called "these"', () => {
    expect(at('zh-TW', 1)).toEqual(['7 行。完全不用等的話要 11 拍（工程師稱為週期）。這個程式用了 12 拍。浪費了 1 拍：這就是鬼。',
      '12 拍變 11 拍，鬼不見了。', '你移動的那一行不需要那個值，剛好補上本來浪費的那一拍。']);
    expect(at('zh-TW', 2)[0]).toContain('這些就是鬼');
    expect(at('zh-TW', 2)[2]).toContain('那幾拍');
  });
  it.each(['zh-CN', 'ja', 'ko', 'vi'] as const)('%s: 1 and 2 use different sentences', (lang) => {
    const one = at(lang, 1).map((s) => s.replace(/\d+/g, '#'));
    const two = at(lang, 2).map((s) => s.replace(/\d+/g, '#'));
    expect(one[0]).not.toBe(two[0]);
  });
});
