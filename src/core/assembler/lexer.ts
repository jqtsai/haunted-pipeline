// Lexer: one line of source text -> tokens.
//
// mips-subset.md, "Assembler": comments with `#`; labels `name:`; registers by name ($t0)
// and number ($8); never crash on bad input.
//
// The lexer never throws. Characters it cannot use become `error` tokens; the parser
// turns the first one on a line into an AsmError.
import { coded, type Coded } from '../messages';

export type TokenKind =
  | 'ident'     // mnemonics, labels, directive names (with leading '.')
  | 'register'  // `$` followed by letters/digits; validity is checked by the parser
  | 'number'    // decimal, 0x hex, 0b binary, optional sign, or a 'c' character literal
  | 'string'    // "..." with escapes decoded into `str`
  | 'comma'
  | 'lparen'
  | 'rparen'
  | 'colon'
  | 'error';

export interface Token {
  kind: TokenKind;
  /** Raw source text of the token. */
  text: string;
  line: number;
  /** 1-based column of the first character. */
  column: number;
  /** Numeric value for `number` tokens. */
  value?: number;
  /** v4: a decimal literal with a fraction or exponent (`1.5`, `-2e-3`), for .float/.double. */
  float?: boolean;
  /** Decoded contents for `string` tokens. */
  str?: string;
  /** English message for `error` tokens. */
  message?: string;
  /** The same message with its code and arguments (v5 R3.1). */
  coded?: Coded;
}

export function splitLines(source: string): string[] {
  return source.split(/\r\n|\r|\n/);
}

const ESCAPES: Readonly<Record<string, string>> = {
  n: '\n', t: '\t', r: '\r', '0': '\0', '\\': '\\', '"': '"', "'": "'",
};

const IDENT_START = /[A-Za-z_.]/;
const IDENT_PART = /[A-Za-z0-9_.]/;
const WORD_PART = /[A-Za-z0-9_]/;
const NUMBER = /^[-+]?(?:0[xX][0-9a-fA-F]+|0[bB][01]+|[0-9]+)/;
/** v4: decimal float literal (mips-subset.md, `.float` and `.double`). Needs a fraction or an exponent. */
const FLOAT = /^[-+]?[0-9]+(?:\.[0-9]*)?(?:[eE][-+]?[0-9]+)?/;

function parseNumber(text: string): number {
  let sign = 1;
  let body = text;
  if (body.startsWith('-') || body.startsWith('+')) {
    if (body.startsWith('-')) sign = -1;
    body = body.slice(1);
  }
  const lower = body.toLowerCase();
  let magnitude: number;
  if (lower.startsWith('0x')) magnitude = parseInt(lower.slice(2), 16);
  else if (lower.startsWith('0b')) magnitude = parseInt(lower.slice(2), 2);
  else magnitude = Number(body);
  // Huge literals lose precision but stay far outside every accepted range.
  return sign * magnitude;
}

/** Reads a quoted body starting after the opening quote. Returns the decoded text and end index (after the closing quote). */
function readQuoted(
  text: string,
  start: number,
  quote: '"' | "'",
): { ok: true; value: string; end: number } | { ok: false; coded: Coded; end: number } {
  let out = '';
  let i = start;
  while (i < text.length) {
    const c = text[i]!;
    if (c === quote) return { ok: true, value: out, end: i + 1 };
    if (c === '\\') {
      const next = text[i + 1];
      if (next === undefined) break;
      const decoded = ESCAPES[next];
      if (decoded === undefined) {
        // Skip to the closing quote so lexing can continue after this literal.
        let j = i + 2;
        while (j < text.length && text[j] !== quote) j += text[j] === '\\' ? 2 : 1;
        return { ok: false, coded: coded('asm.unknownEscape', { ch: next }), end: Math.min(j + 1, text.length) };
      }
      out += decoded;
      i += 2;
      continue;
    }
    out += c;
    i += 1;
  }
  return {
    ok: false,
    coded: coded(quote === '"' ? 'asm.unterminatedString' : 'asm.unterminatedChar'),
    end: text.length,
  };
}

export function lexLine(text: string, line: number): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const push = (kind: TokenKind, start: number, end: number, extra: Partial<Token> = {}): void => {
    tokens.push({ kind, text: text.slice(start, end), line, column: start + 1, ...extra, ...(extra.coded === undefined ? {} : { message: extra.coded.message }) });
  };

  while (i < text.length) {
    const c = text[i]!;
    if (c === ' ' || c === '\t' || c === '\v' || c === '\f' || /\s/.test(c)) {
      i += 1;
      continue;
    }
    if (c === '#') break;
    if (c === ',') { push('comma', i, i + 1); i += 1; continue; }
    if (c === '(') { push('lparen', i, i + 1); i += 1; continue; }
    if (c === ')') { push('rparen', i, i + 1); i += 1; continue; }
    if (c === ':') { push('colon', i, i + 1); i += 1; continue; }

    if (c === '"') {
      const r = readQuoted(text, i + 1, '"');
      if (r.ok) push('string', i, r.end, { str: r.value });
      else push('error', i, r.end, { coded: r.coded });
      i = r.end;
      continue;
    }

    if (c === "'") {
      const r = readQuoted(text, i + 1, "'");
      if (r.ok && [...r.value].length === 1) {
        push('number', i, r.end, { value: r.value.codePointAt(0)! });
      } else {
        push('error', i, r.end, { coded: r.ok ? coded('asm.malformedChar') : r.coded });
      }
      i = r.end;
      continue;
    }

    if (c === '$') {
      let j = i + 1;
      while (j < text.length && WORD_PART.test(text[j]!)) j += 1;
      push('register', i, j);
      i = j;
      continue;
    }

    const signed = c === '-' || c === '+';
    if (/[0-9]/.test(c) || (signed && /[0-9]/.test(text[i + 1] ?? ''))) {
      const fl = FLOAT.exec(text.slice(i));
      if (fl !== null && /[.eE]/.test(fl[0]) && !/^[-+]?0[xXbB]/.test(fl[0]) && !WORD_PART.test(text[i + fl[0].length] ?? '')) {
        push('number', i, i + fl[0].length, { value: Number(fl[0]), float: true });
        i += fl[0].length;
        continue;
      }
      let j = i + (signed ? 1 : 0);
      while (j < text.length && WORD_PART.test(text[j]!)) j += 1;
      const raw = text.slice(i, j);
      const exact = NUMBER.exec(raw);
      if (exact === null || exact[0].length !== raw.length) {
        push('error', i, j, { coded: coded('asm.malformedNumber', { text: raw.length > 40 ? raw.slice(0, 40) + '...' : raw }) });
      } else {
        push('number', i, j, { value: parseNumber(raw) });
      }
      i = j;
      continue;
    }

    if (IDENT_START.test(c)) {
      let j = i + 1;
      while (j < text.length && IDENT_PART.test(text[j]!)) j += 1;
      push('ident', i, j);
      i = j;
      continue;
    }

    // Unknown character: report one code point so surrogate pairs stay whole.
    const cp = text.codePointAt(i)!;
    const len = cp > 0xffff ? 2 : 1;
    const shown = cp < 0x20 || cp === 0x7f ? `U+${cp.toString(16).toUpperCase().padStart(4, '0')}` : String.fromCodePoint(cp);
    push('error', i, i + len, { coded: coded('asm.unexpectedChar', { ch: shown }) });
    i += len;
  }
  return tokens;
}
