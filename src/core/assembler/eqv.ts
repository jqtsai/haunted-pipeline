// .eqv substitution (v4 R3.2).
//
// mips-subset.md, "Assembler": `.eqv NAME tokens` (textual substitution of later occurrences of NAME,
// as MARS does). Follows MARS 4.5 (mars/assembler/Tokenizer.java, processEqv):
//   - `.eqv NAME expression` records everything after NAME up to a comment; it needs at least one token.
//   - NAME may not appear in its own expression, and may not be redefined with a different expression.
//   - Each later identifier equal to NAME is replaced by the expression text, and the line is lexed again,
//     so an expression may use an earlier .eqv name.
// Columns in later error messages refer to the substituted text, as in MARS.
import { asmError, quote, type AsmError } from './errors';
import { lexLine } from './lexer';

/** Upper bound on substitutions per line, so a pathological chain cannot hang the assembler. */
export const MAX_SUBSTITUTIONS = 200;

export class EqvTable {
  private readonly map = new Map<string, string>();
  /**
   * Returns the line text to parse (after substitution), or null when the line is a .eqv definition.
   * Problems are added to `errors`; the line is then returned unchanged.
   */
  process(text: string, lineNo: number, errors: AsmError[]): string | null {
    const tokens = lexLine(text, lineNo);
    const dirPos = tokens[0]?.text.toLowerCase() === '.eqv' ? 0 : tokens[2]?.text.toLowerCase() === '.eqv' && tokens[1]?.kind === 'colon' ? 2 : -1;
    if (dirPos >= 0) {
      const dir = tokens[dirPos]!;
      const name = tokens[dirPos + 1];
      if (name === undefined || tokens.length < dirPos + 3) {
        errors.push(asmError(lineNo, dir.column, 'Too few operands for .eqv (write .eqv NAME value)'));
        return null;
      }
      if (name.kind !== 'ident' || name.text.startsWith('.')) {
        errors.push(asmError(lineNo, name.column, `Malformed .eqv: ${quote(name.text)} is not a name`));
        return null;
      }
      const rest = tokens.slice(dirPos + 2);
      if (rest.some((t) => t.text === name.text)) {
        errors.push(asmError(lineNo, dir.column, `Cannot substitute ${name.text} for itself in .eqv`));
        return null;
      }
      const last = rest[rest.length - 1]!;
      const expression = text.slice(rest[0]!.column - 1, last.column - 1 + last.text.length);
      const old = this.map.get(name.text);
      if (old !== undefined && old !== expression) {
        errors.push(asmError(lineNo, name.column, `${quote(name.text)} is already defined by .eqv`));
        return null;
      }
      this.map.set(name.text, expression);
      return null;
    }
    if (this.map.size === 0) return text;
    let line = text;
    for (let n = 0; n < MAX_SUBSTITUTIONS; n++) {
      const hit = lexLine(line, lineNo).find((t) => t.kind === 'ident' && this.map.has(t.text));
      if (hit === undefined) return line;
      line = line.slice(0, hit.column - 1) + this.map.get(hit.text)! + line.slice(hit.column - 1 + hit.text.length);
    }
    errors.push(asmError(lineNo, 1, `Too many .eqv substitutions on this line (more than ${MAX_SUBSTITUTIONS})`));
    return text;
  }
}
