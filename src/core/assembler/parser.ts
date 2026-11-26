// Parser: tokens -> statements (labels, directives, instructions) plus errors.
//
// mips-subset.md, "Assembler":
//   - Sections `.data`, `.text`; directives start with '.'.
//   - Labels `name:` (alone on a line, or before a directive/instruction; several are allowed).
//   - Registers by name ($t0) and number ($8).
//   - Addressing: `offset($reg)` and `label($reg)` / `label` for loads and stores.
//   - Errors carry line and column; parsing continues on the next line.
//
// Operands may be separated by commas or, as MARS also accepts, by whitespace alone.

import { parseFpRegister, parseRegister, type Reg } from '../isa';
import { asmError, quote, type AsmError } from './errors';
import { lexLine, splitLines, type Token } from './lexer';
import { EqvTable } from './eqv';
import { coded, type Coded } from '../messages';

export type MemOffset = { kind: 'imm'; value: number } | { kind: 'label'; name: string } | null;

export type Operand =
  | { kind: 'reg'; reg: Reg; tok: Token }
  /** v4: an FP register $f0..$f31, by number. */
  | { kind: 'freg'; reg: number; tok: Token }
  | { kind: 'imm'; value: number; tok: Token }
  | { kind: 'label'; name: string; tok: Token }
  | { kind: 'mem'; base: Reg; offset: MemOffset; tok: Token };

export interface LabelStatement {
  kind: 'label';
  name: string;
  line: number;
  column: number;
}

export interface DirectiveStatement {
  kind: 'directive';
  /** Lower-case, including the leading '.', e.g. ".word". */
  name: string;
  args: Token[];
  line: number;
  column: number;
}

export interface InstrStatement {
  kind: 'instr';
  /** Lower-case mnemonic. */
  mnemonic: string;
  operands: Operand[];
  line: number;
  column: number;
  /** Source text of the statement without label or comment, e.g. "blt $t0, $t1, loop". */
  text: string;
}

export type Statement = LabelStatement | DirectiveStatement | InstrStatement;

export interface ParseResult {
  statements: Statement[];
  errors: AsmError[];
  sourceLines: string[];
}

const describe = (t: Token): string => (t.kind === 'comma' ? '","' : quote(t.text));

class LineError extends Error {
  constructor(readonly error: AsmError) {
    super(error.message);
  }
}

function fail(t: Token | undefined, fallbackLine: number, fallbackColumn: number, message: Coded): never {
  throw new LineError(asmError(t?.line ?? fallbackLine, t?.column ?? fallbackColumn, message));
}

function endColumn(tokens: readonly Token[]): number {
  const last = tokens[tokens.length - 1];
  return last === undefined ? 1 : last.column + last.text.length;
}

function parseRegisterToken(t: Token): Reg {
  const r = parseRegister(t.text);
  if (r === undefined) fail(t, t.line, t.column, coded('asm.unknownRegister', { name: quote(t.text) }));
  return r;
}

/** Parses `(reg)` starting at tokens[i] (which must be '('). Returns the register and the index after ')'. */
function parseBase(tokens: readonly Token[], i: number, lineNo: number): { base: Reg; next: number } {
  const open = tokens[i]!;
  const regTok = tokens[i + 1];
  if (regTok === undefined || regTok.kind !== 'register') {
    fail(regTok, lineNo, open.column + 1, coded('asm.expectedRegAfterParen'));
  }
  const base = parseRegisterToken(regTok);
  const close = tokens[i + 2];
  if (close === undefined || close.kind !== 'rparen') {
    fail(close, lineNo, regTok.column + regTok.text.length, coded('asm.expectedCloseParen', { name: quote(regTok.text) }));
  }
  return { base, next: i + 3 };
}

function parseOperand(tokens: readonly Token[], i: number, lineNo: number): { op: Operand; next: number } {
  const t = tokens[i]!;
  const next = tokens[i + 1];
  switch (t.kind) {
    case 'register': {
      const f = parseFpRegister(t.text);
      if (f !== undefined) return { op: { kind: 'freg', reg: f, tok: t }, next: i + 1 };
      return { op: { kind: 'reg', reg: parseRegisterToken(t), tok: t }, next: i + 1 };
    }
    case 'number': {
      if (next?.kind === 'lparen') {
        const { base, next: after } = parseBase(tokens, i + 1, lineNo);
        return { op: { kind: 'mem', base, offset: { kind: 'imm', value: t.value! }, tok: t }, next: after };
      }
      return { op: { kind: 'imm', value: t.value!, tok: t }, next: i + 1 };
    }
    case 'ident': {
      if (next?.kind === 'lparen') {
        const { base, next: after } = parseBase(tokens, i + 1, lineNo);
        return { op: { kind: 'mem', base, offset: { kind: 'label', name: t.text }, tok: t }, next: after };
      }
      return { op: { kind: 'label', name: t.text, tok: t }, next: i + 1 };
    }
    case 'lparen': {
      const { base, next: after } = parseBase(tokens, i, lineNo);
      return { op: { kind: 'mem', base, offset: null, tok: t }, next: after };
    }
    default:
      return fail(t, lineNo, t.column, coded('asm.unexpectedInOperands', { what: describe(t) }));
  }
}

function parseOperands(tokens: readonly Token[], start: number, lineNo: number): Operand[] {
  const ops: Operand[] = [];
  let i = start;
  while (i < tokens.length) {
    const { op, next } = parseOperand(tokens, i, lineNo);
    ops.push(op);
    i = next;
    const sep = tokens[i];
    if (sep?.kind === 'comma') {
      if (i + 1 >= tokens.length) fail(sep, lineNo, sep.column, coded('asm.expectedOperand'));
      i += 1;
    }
  }
  return ops;
}

function parseDirectiveArgs(tokens: readonly Token[], start: number, lineNo: number): Token[] {
  const args: Token[] = [];
  let i = start;
  while (i < tokens.length) {
    const t = tokens[i]!;
    if (t.kind !== 'number' && t.kind !== 'string' && t.kind !== 'ident') {
      fail(t, lineNo, t.column, coded('asm.unexpectedInDirective', { what: describe(t) }));
    }
    args.push(t);
    i += 1;
    const sep = tokens[i];
    if (sep?.kind === 'comma') {
      if (i + 1 >= tokens.length) fail(sep, lineNo, sep.column, coded('asm.expectedValue'));
      i += 1;
    }
  }
  return args;
}

function parseLine(text: string, lineNo: number, out: Statement[]): void {
  const tokens = lexLine(text, lineNo);
  let i = 0;
  // Leading labels: `name:` (possibly several).
  while (tokens[i]?.kind === 'ident' && tokens[i + 1]?.kind === 'colon') {
    const t = tokens[i]!;
    if (t.text.startsWith('.')) fail(t, lineNo, t.column, coded('asm.labelDot', { name: quote(t.text) }));
    out.push({ kind: 'label', name: t.text, line: lineNo, column: t.column });
    i += 2;
  }
  const bad = tokens.find((t) => t.kind === 'error');
  if (bad !== undefined) fail(bad, lineNo, bad.column, bad.coded ?? coded('asm.invalidToken'));
  const head = tokens[i];
  if (head === undefined) return;
  if (head.kind !== 'ident') {
    fail(head, lineNo, head.column, coded('asm.expectedStatement', { what: describe(head) }));
  }
  if (tokens[i + 1]?.kind === 'colon') {
    // Only reachable for names that start with '.', handled above; keep a clear message anyway.
    fail(head, lineNo, head.column, coded('asm.invalidLabel', { name: quote(head.text) }));
  }

  if (head.text.startsWith('.')) {
    const args = parseDirectiveArgs(tokens, i + 1, lineNo);
    out.push({ kind: 'directive', name: head.text.toLowerCase(), args, line: lineNo, column: head.column });
    return;
  }

  const operands = parseOperands(tokens, i + 1, lineNo);
  const rest = tokens.slice(i);
  const stmtText = text.slice(head.column - 1, endColumn(rest) - 1).trim();
  out.push({
    kind: 'instr',
    mnemonic: head.text.toLowerCase(),
    operands,
    line: lineNo,
    column: head.column,
    text: stmtText,
  });
}

/** Never throws: every problem becomes an AsmError and parsing continues with the next line. */
export function parse(source: string): ParseResult {
  const sourceLines = splitLines(source);
  const statements: Statement[] = [];
  const errors: AsmError[] = [];
  const eqv = new EqvTable();
  sourceLines.forEach((raw, index) => {
    const lineNo = index + 1;
    const lineStatements: Statement[] = [];
    try {
      // v4: .eqv definitions are consumed here and later uses substituted (eqv.ts).
      const text = eqv.process(raw, lineNo, errors);
      if (text === null) return;
      parseLine(text, lineNo, lineStatements);
      statements.push(...lineStatements);
    } catch (e) {
      if (e instanceof LineError) {
        errors.push(e.error);
        // Keep labels defined before the error so later references do not cascade into
        // "undefined label" errors.
        statements.push(...lineStatements.filter((s) => s.kind === 'label'));
      } else {
        errors.push(asmError(lineNo, 1, coded('asm.internal')));
      }
    }
  });
  return { statements, errors, sourceLines };
}
