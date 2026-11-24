import { describe, expect, it } from 'vitest';
import { lexLine, splitLines } from '../../../src/core/assembler/lexer';

const kinds = (text: string) => lexLine(text, 1).map((t) => t.kind);

describe('lexer', () => {
  it('tokenizes an instruction with registers, numbers and punctuation', () => {
    const toks = lexLine('lw $t0, -4($sp)', 3);
    expect(toks.map((t) => [t.kind, t.text, t.column])).toEqual([
      ['ident', 'lw', 1],
      ['register', '$t0', 4],
      ['comma', ',', 7],
      ['number', '-4', 9],
      ['lparen', '(', 11],
      ['register', '$sp', 12],
      ['rparen', ')', 15],
    ]);
    expect(toks.every((t) => t.line === 3)).toBe(true);
  });

  it('reads decimal, hex, binary and character literals', () => {
    const vals = lexLine("10 -7 0x1F 0XfF 0b101 +3 'A' '\\n'", 1).map((t) => t.value);
    expect(vals).toEqual([10, -7, 31, 255, 5, 3, 65, 10]);
  });

  it('strips comments but keeps # inside strings', () => {
    expect(kinds('add $t0, $t1, $t2 # sum')).toEqual(['ident', 'register', 'comma', 'register', 'comma', 'register']);
    const toks = lexLine('msg: .asciiz "a # b" # real comment', 1);
    expect(toks.map((t) => t.kind)).toEqual(['ident', 'colon', 'ident', 'string']);
    expect(toks[3]!.str).toBe('a # b');
  });

  it('decodes string escapes', () => {
    const t = lexLine('"x\\n\\t\\"q\\"\\\\\\0"', 1)[0]!;
    expect(t.kind).toBe('string');
    expect(t.str).toBe('x\n\t"q"\\\0');
  });

  it('reports malformed strings and characters as error tokens with a column', () => {
    const unterminated = lexLine('.asciiz "abc', 1);
    expect(unterminated[1]).toMatchObject({ kind: 'error', column: 9, message: 'Unterminated string literal' });
    expect(lexLine('"a\\q"', 1)[0]).toMatchObject({ kind: 'error', message: 'Unknown escape sequence "\\q"' });
    expect(lexLine("'ab'", 1)[0]).toMatchObject({ kind: 'error', message: 'Malformed character literal' });
  });

  it('reports unknown characters and malformed numbers', () => {
    expect(lexLine('add @', 1)[1]).toMatchObject({ kind: 'error', column: 5, message: 'Unexpected character "@"' });
    expect(lexLine('li $t0, 12abc', 1)[3]).toMatchObject({ kind: 'error', column: 9 });
    expect(lexLine('0x', 1)[0]!.kind).toBe('error');
  });

  it('keeps surrogate pairs whole in error tokens', () => {
    const t = lexLine('👻', 1)[0]!;
    expect(t).toMatchObject({ kind: 'error', text: '👻', message: 'Unexpected character "👻"' });
  });

  it('splits LF, CRLF and CR line endings', () => {
    expect(splitLines('a\nb\r\nc\rd')).toEqual(['a', 'b', 'c', 'd']);
    expect(splitLines('')).toEqual(['']);
  });
});
