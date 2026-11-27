// Friendly errors (v6 R3, design.md section 5): every assembler and runtime error gets a short ghost line
// and one next step that names the line, the fix and the button. DOM-free. The core messages, the CLI and the
// teacher report are not touched; this adds to what the page shows.
// Next steps use only {line} and {column}, which every error carries, so no placeholder is ever left open (V6-6).
import { CORE_MESSAGES } from '../core/messages';
import { t } from './i18n';
export type FriendlyCategory =
  | 'instr' | 'register' | 'operands' | 'number' | 'label' | 'target' | 'directive' | 'text'
  | 'overflow' | 'divide' | 'break' | 'align' | 'syscall' | 'input' | 'heap' | 'loop' | 'wander' | 'empty' | 'slot'
  | 'generic';
export const CATEGORIES: readonly FriendlyCategory[] = ['instr', 'register', 'operands', 'number', 'label', 'target', 'directive', 'text',
  'overflow', 'divide', 'break', 'align', 'syscall', 'input', 'heap', 'loop', 'wander', 'empty', 'slot', 'generic'];
const TABLE: Readonly<Record<Exclude<FriendlyCategory, 'generic'>, readonly string[]>> = {
  instr: ['asm.unknownInstruction', 'asm.outsideText'],
  register: ['asm.unknownRegister', 'asm.expectedRegAfterParen', 'asm.evenRegister'],
  operands: ['asm.operandCount.one', 'asm.operandCount.other', 'asm.operandMust', 'asm.regOrImm', 'asm.expectedOperand', 'asm.unexpectedInOperands', 'asm.expectedCloseParen'],
  number: ['asm.numberValue', 'asm.numberSize', 'asm.numberAmount', 'asm.fits32', 'asm.fits16', 'asm.fitsByte', 'asm.spaceSize', 'asm.alignAmount', 'asm.conditionCode',
    'asm.imm16s', 'asm.imm16u', 'asm.shiftAmount', 'asm.offset32', 'asm.address32', 'asm.imm32', 'asm.malformedNumber', 'asm.expectedValue'],
  label: ['asm.undefinedLabel', 'asm.duplicateLabel', 'asm.labelDot', 'asm.invalidLabel'],
  target: ['asm.branchAlign', 'asm.branchFar', 'asm.jumpAlign', 'asm.jumpRegion'],
  directive: ['asm.directiveArgs.one', 'asm.directiveArgs.other', 'asm.unknownDirective', 'asm.expectsString', 'asm.dataOnly', 'asm.dataTooLarge',
    'asm.eqvTooFew', 'asm.eqvMalformed', 'asm.eqvSelf', 'asm.eqvDefined', 'asm.eqvTooMany', 'asm.unexpectedInDirective'],
  text: ['asm.unterminatedString', 'asm.unterminatedChar', 'asm.malformedChar', 'asm.unknownEscape', 'asm.unexpectedChar', 'asm.invalidToken', 'asm.expectedStatement', 'asm.internal'],
  overflow: ['rt.overflow', 'rt.overflowAddS'],
  divide: ['rt.divzero', 'rt.divzeroIn'],
  break: ['rt.break'],
  align: ['rt.alignWord', 'rt.alignDouble'],
  syscall: ['rt.syscallUnsupported'],
  input: ['rt.inputChar', 'rt.inputInt', 'rt.inputFloat', 'rt.inputDouble', 'rt.needInput', 'rt.needInputMcp'],
  heap: ['rt.sbrkNegative', 'rt.sbrkTooBig'],
  loop: ['rt.stepLimit'],
  wander: ['rt.leftProgram'],
  empty: ['rt.noInstructions'],
  slot: ['rt.delaySlot'],
};
const BY_CODE: ReadonlyMap<string, FriendlyCategory> = new Map(
  (Object.entries(TABLE) as [FriendlyCategory, readonly string[]][]).flatMap(([cat, codes]) => codes.map((c) => [c, cat] as const)));
/** Templates inside CORE_MESSAGES that are parts of other messages, not errors a person sees on their own. */
export const NOT_AN_ERROR = (code: string): boolean => /^asm\.(want|ord|kind)\./.test(code) || code === 'rt.line';
/** Every code of the core that is an error with its own category (used by property V6-6). */
export const ERROR_CODES: readonly string[] = Object.keys(CORE_MESSAGES).filter((c) => !NOT_AN_ERROR(c));
export function categoryOf(code: string | undefined): FriendlyCategory {
  return (code === undefined ? undefined : BY_CODE.get(code)) ?? 'generic';
}
export interface Friendly {
  ghost: string;
  next: string;
}
/** The ghost line and the next step for an error. `column` is absent for runtime errors, whose next steps only use the line. */
export function friendlyOf(e: { code?: string | undefined }, where: { line: number; column?: number }): Friendly {
  const cat = categoryOf(e.code);
  const params = { line: where.line, column: where.column ?? 1 };
  return { ghost: t(`ghost.${cat}`, params), next: t(`next.${cat}`, params) };
}
