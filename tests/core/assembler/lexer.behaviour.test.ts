// v5 task 5: the lexer paths that the first mutation run (v4 task 11) showed no test pinned down:
// signs and prefixes of integer literals, which text is a float, the exact error messages and columns,
// and how an unexpected character is shown. Each case asserts a value a user can see.
import { describe, expect, it } from 'vitest';
import { lexLine } from '../../../src/core/assembler/lexer';
const one = (text: string) => lexLine(text, 1)[0]!;
describe('integer literals: sign and base', () => {
  it.each([
    ['5', 5], ['+5', 5], ['-5', -5], ['0x10', 16], ['0X1f', 31], ['-0x10', -16], ['+0x10', 16],
    ['0b101', 5], ['0B11', 3], ['-0b11', -3], ['007', 7], ['-0', -0],
  ])('%s is %s', (text, value) => {
    const t = one(text);
    expect(t.kind).toBe('number');
    expect(t.value).toBe(value);
    expect(t.float).toBeUndefined();
    expect(t.text).toBe(text);
  });
  it('a sign only counts when a digit follows', () => {
    expect(lexLine('-x', 1).map((t) => t.kind)).toEqual(['error', 'ident']);
    expect(lexLine('+', 1)[0]).toMatchObject({ kind: 'error', message: 'Unexpected character "+"' });
  });
});
describe('float literals', () => {
  it.each([['1.5', 1.5], ['-2.25', -2.25], ['+0.5', 0.5], ['3.', 3], ['1e3', 1000], ['2E-2', 0.02], ['-1.5e+1', -15]])('%s is a float %s', (text, value) => {
    const t = one(text);
    expect(t).toMatchObject({ kind: 'number', value, float: true, text, column: 1 });
  });
  it('a float token covers exactly its characters', () => {
    const ts = lexLine('.float 1.5, 2e1', 1);
    expect(ts.map((t) => [t.kind, t.text, t.column])).toEqual([['ident', '.float', 1], ['number', '1.5', 8], ['comma', ',', 11], ['number', '2e1', 13]]);
  });
  it('hex and binary literals are never floats, even when they contain e', () => {
    expect(one('0x1e3')).toMatchObject({ kind: 'number', value: 0x1e3 });
    expect(one('0x1e3').float).toBeUndefined();
    expect(one('-0xe')).toMatchObject({ value: -14 });
  });
  it('a number glued to letters is not a float: 1e3abc is one malformed word, and 1.5x is an integer 1 followed by a name', () => {
    expect(one('1e3abc')).toMatchObject({ kind: 'error', message: 'Malformed number "1e3abc"' });
    expect(lexLine('1e3abc', 1)).toHaveLength(1);
    const ts = lexLine('1.5x', 1);
    expect(ts[0]!.float).toBeUndefined();
    expect(ts.map((t) => [t.kind, t.text])).toEqual([['number', '1'], ['ident', '.5x']]);
  });
});
describe('malformed numbers', () => {
  it('names the text, keeps the code and arguments, and covers the whole word', () => {
    const ts = lexLine('addi $t0, 12ab, 3', 1);
    const bad = ts.find((t) => t.kind === 'error')!;
    expect(bad).toMatchObject({ text: '12ab', column: 11, message: 'Malformed number "12ab"' });
    expect(bad.coded).toMatchObject({ code: 'asm.malformedNumber', args: { text: '12ab' } });
    expect(ts[ts.length - 1]).toMatchObject({ kind: 'number', value: 3 });
  });
  it('0x and 0b with no digits, and 0b with a digit past 1, are malformed', () => {
    for (const text of ['0x', '0b', '0b12', '0xg', '09z']) expect(one(text), text).toMatchObject({ kind: 'error' });
  });
  it('a literal of exactly 40 characters is shown whole and a longer one is cut at 40 with "..."', () => {
    const forty = `1${'x'.repeat(39)}`;
    const fortyOne = `1${'x'.repeat(40)}`;
    expect(one(forty).message).toBe(`Malformed number "${forty}"`);
    expect(one(fortyOne).message).toBe(`Malformed number "${fortyOne.slice(0, 40)}..."`);
    expect(one(fortyOne).coded!.args).toEqual({ text: `${fortyOne.slice(0, 40)}...` });
  });
});
describe('registers and names', () => {
  it('a register runs to the end of its word and no further', () => {
    const ts = lexLine('$t0,$ra', 1);
    expect(ts.map((t) => [t.kind, t.text])).toEqual([['register', '$t0'], ['comma', ','], ['register', '$ra']]);
    expect(lexLine('$', 1)[0]).toMatchObject({ kind: 'register', text: '$' });
    expect(lexLine('$f12', 1)[0]).toMatchObject({ kind: 'register', text: '$f12' });
  });
  it('a name ends at the first character that cannot be in one, and a colon is its own token at the right column', () => {
    const ts = lexLine('loop.1: nop', 1);
    expect(ts.map((t) => [t.kind, t.text, t.column])).toEqual([['ident', 'loop.1', 1], ['colon', ':', 7], ['ident', 'nop', 9]]);
    expect(lexLine('a:b', 1).map((t) => [t.text, t.column])).toEqual([['a', 1], [':', 2], ['b', 3]]);
  });
  it('a word at the very end of the line is complete', () => {
    expect(one('abc')).toMatchObject({ kind: 'ident', text: 'abc' });
    expect(one('$abc')).toMatchObject({ kind: 'register', text: '$abc' });
    expect(one('123')).toMatchObject({ kind: 'number', text: '123' });
  });
});
describe('unexpected characters', () => {
  it('a control character is shown as U+ and four upper-case hex digits', () => {
    expect(one('\u0001').message).toBe('Unexpected character "U+0001"');
    expect(one('\u001f').message).toBe('Unexpected character "U+001F"');
    expect(one('\u007f').message).toBe('Unexpected character "U+007F"');
    expect(one('\u0001').coded!.args).toEqual({ ch: 'U+0001' });
  });
  it('a printable character is shown as it is, including the first one after the control range and DEL neighbours', () => {
    expect(one('!').message).toBe('Unexpected character "!"');
    expect(one('\u0080').message).toBe('Unexpected character "\u0080"');
    expect(one('é').message).toBe('Unexpected character "é"');
    expect(one('~').message).toBe('Unexpected character "~"');
  });
  it('code point 0xffff is one UTF-16 unit and U+10000 is two, so the next token keeps its column', () => {
    const bmp = lexLine('\uffff x', 1);
    expect(bmp[0]).toMatchObject({ kind: 'error', text: '\uffff' });
    expect(bmp[1]).toMatchObject({ text: 'x', column: 3 });
    const astral = lexLine('\u{10000} x', 1);
    expect(astral[0]).toMatchObject({ kind: 'error', text: '\u{10000}' });
    expect(astral[0]!.text).toHaveLength(2);
    expect(astral[1]).toMatchObject({ text: 'x', column: 4 });
  });
});
describe('quoted text', () => {
  it('the two unterminated messages differ, carry their code and run to the end of the line', () => {
    const s = one('"abc');
    const c = one("'a");
    expect(s).toMatchObject({ kind: 'error', message: 'Unterminated string literal', text: '"abc' });
    expect(s.coded!.code).toBe('asm.unterminatedString');
    expect(c).toMatchObject({ kind: 'error', message: 'Unterminated character literal', text: "'a" });
    expect(c.coded!.code).toBe('asm.unterminatedChar');
  });
  it('a backslash as the last character leaves the string unterminated', () => {
    expect(one('"abc\\')).toMatchObject({ kind: 'error', message: 'Unterminated string literal' });
  });
  it('an unknown escape names the letter and lexing continues after the closing quote', () => {
    const ts = lexLine('"a\\qb" 7', 1);
    expect(ts[0]).toMatchObject({ kind: 'error', message: 'Unknown escape sequence "\\q"', text: '"a\\qb"' });
    expect(ts[1]).toMatchObject({ kind: 'number', value: 7, column: 8 });
  });
});
