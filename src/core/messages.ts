// Error messages of the assembler and the simulator, with a stable code and named arguments (v5 R3.1).
// mips-subset.md, "Assembler": errors report line number, column and a short message. The English
// `message` stays in the data; the UI, the CLI and the teacher report translate `code` + `args`
// through the language catalogues (src/ui/i18n), whose English text is these templates.
// An argument value that starts with "@" names another template (used for ordinals and operand kinds);
// a number argument is shown with thousands separators.
export const CORE_MESSAGES = {
  // ---- assembler: directives ----
  'asm.dataTooLarge': 'Data segment is larger than {max} bytes',
  'asm.directiveArgs.one': '{name} expects {want} argument, found {found}',
  'asm.directiveArgs.other': '{name} expects {want} arguments, found {found}',
  'asm.want.exactly': '{n}',
  'asm.want.atLeast': 'at least {n}',
  'asm.want.range': '{min} to {max}',
  'asm.numberValue': '{name} value must be a number, found {found}',
  'asm.numberSize': '.space size must be a number, found {found}',
  'asm.numberAmount': '.align amount must be a number, found {found}',
  'asm.fits32': 'Value {text} does not fit in 32 bits',
  'asm.fits16': 'Value {text} does not fit in 16 bits',
  'asm.fitsByte': 'Value {text} does not fit in a byte',
  'asm.expectsString': '{name} expects a string in double quotes, found {found}',
  'asm.spaceSize': '.space size must be a non-negative integer, found {text}',
  'asm.alignAmount': '.align amount must be 0, 1, 2 or 3, found {text}',
  'asm.unknownDirective': 'Unknown directive {name}',
  'asm.outsideText': 'Instruction {name} is outside .text',
  'asm.dataOnly': '{name} is only allowed in .data',
  // ---- assembler: .eqv ----
  'asm.eqvTooFew': 'Too few operands for .eqv (write .eqv NAME value)',
  'asm.eqvMalformed': 'Malformed .eqv: {name} is not a name',
  'asm.eqvSelf': 'Cannot substitute {name} for itself in .eqv',
  'asm.eqvDefined': '{name} is already defined by .eqv',
  'asm.eqvTooMany': 'Too many .eqv substitutions on this line (more than {max})',
  // ---- assembler: parser and lexer ----
  'asm.unknownRegister': 'Unknown register {name}',
  'asm.expectedRegAfterParen': 'Expected a register after "("',
  'asm.expectedCloseParen': 'Expected ")" after {name}',
  'asm.unexpectedInOperands': 'Unexpected {what} in operands',
  'asm.expectedOperand': 'Expected an operand after ","',
  'asm.unexpectedInDirective': 'Unexpected {what} in directive arguments',
  'asm.expectedValue': 'Expected a value after ","',
  'asm.labelDot': 'Label names cannot start with "." ({name})',
  'asm.invalidToken': 'Invalid token',
  'asm.expectedStatement': 'Expected a label, directive or instruction, found {what}',
  'asm.invalidLabel': 'Invalid label {name}',
  'asm.internal': 'Internal assembler error',
  'asm.unknownEscape': 'Unknown escape sequence "\\{ch}"',
  'asm.unterminatedString': 'Unterminated string literal',
  'asm.unterminatedChar': 'Unterminated character literal',
  'asm.malformedChar': 'Malformed character literal',
  'asm.malformedNumber': 'Malformed number "{text}"',
  'asm.unexpectedChar': 'Unexpected character "{ch}"',
  // ---- assembler: instructions and pseudo-instructions ----
  'asm.operandCount.one': '{mnemonic} expects {n} operand, found {found}',
  'asm.operandCount.other': '{mnemonic} expects {n} operands, found {found}',
  'asm.ord.first': 'first',
  'asm.ord.second': 'second',
  'asm.ord.third': 'third',
  'asm.ord.fourth': 'fourth',
  'asm.kind.reg': 'a register',
  'asm.kind.imm': 'an immediate value',
  'asm.kind.label': 'a label',
  'asm.kind.mem': 'a memory address such as 4($sp) or a label',
  'asm.kind.freg': 'a floating-point register ($f0 to $f31)',
  'asm.operandMust': 'The {ordinal} operand of {mnemonic} must be {want}',
  'asm.evenRegister': '{mnemonic} needs an even-numbered register for a double, found {found}',
  'asm.conditionCode': 'Condition code {text} must be 0 to 7',
  'asm.imm16s': 'Immediate {text} does not fit in 16 bits (signed range -32768 to 32767)',
  'asm.imm16u': 'Immediate {text} does not fit in 16 bits (unsigned range 0 to 65535)',
  'asm.shiftAmount': 'Shift amount {text} must be 0 to 31',
  'asm.offset32': 'Offset {text} does not fit in 32 bits',
  'asm.address32': 'Address {text} does not fit in 32 bits',
  'asm.imm32': 'Immediate {text} does not fit in 32 bits',
  'asm.regOrImm': 'The second operand of {mnemonic} must be a register or an immediate value',
  'asm.unknownInstruction': 'Unknown instruction {name}',
  // ---- assembler: labels ----
  'asm.duplicateLabel': 'Duplicate label {name} (first defined on line {first})',
  'asm.undefinedLabel': 'Undefined label {name}',
  'asm.branchAlign': 'Branch target {name} is not word-aligned',
  'asm.branchFar': 'Branch target {name} is too far away ({offset} instructions)',
  'asm.jumpAlign': 'Jump target {name} is not word-aligned',
  'asm.jumpRegion': 'Jump target {name} is outside the 256 MB region of the jump',
  // ---- simulator: runtime errors ----
  'rt.line': 'Line {line}: {message}',
  'rt.overflow': 'Arithmetic overflow in {op}',
  'rt.overflowAddS': 'Arithmetic overflow in add.s (the result is infinite)',
  'rt.divzero': 'Divide by zero',
  'rt.divzeroIn': 'Divide by zero in "{pseudo}"',
  'rt.break': 'break instruction executed',
  'rt.alignWord': 'Unaligned word access at address {addr}',
  'rt.alignDouble': 'Unaligned doubleword access at address {addr} (ldc1/sdc1 need a multiple of 8)',
  'rt.syscallUnsupported': 'Unsupported syscall service {service} (supported: {list})',
  'rt.inputChar': 'Invalid char input: the line is empty (syscall 12)',
  'rt.inputInt': 'Invalid integer input {shown} (syscall 5 reads an integer)',
  'rt.inputFloat': 'Invalid float input {shown} (syscall 6)',
  'rt.inputDouble': 'Invalid double input {shown} (syscall 7)',
  'rt.sbrkNegative': 'sbrk request ({n}) is a negative heap amount (syscall 9)',
  'rt.sbrkTooBig': 'sbrk request ({n}) exceeds the available heap (syscall 9)',
  'rt.stepLimit': 'Step limit reached ({n} instructions)',
  'rt.delaySlot': 'A branch or jump in a delay slot is not supported (delayed branching is on)',
  'rt.noInstructions': 'The program has no instructions',
  'rt.leftProgram': 'Execution left the program at address {addr} (missing exit syscall?)',
  'rt.needInput': 'The program asked for input (syscall {service}) but no more input lines were given. Use --input or --input-file.',
  'rt.needInputMcp': 'The program asked for input (syscall {service}) but no more input lines were given. Pass them in the "input" argument.',
} as const;
export type MessageCode = keyof typeof CORE_MESSAGES;
export type MsgArgs = Readonly<Record<string, string | number>>;
/** A message with its code and arguments; `message` is the English text. */
export interface Coded {
  readonly code: MessageCode;
  readonly args: MsgArgs;
  readonly message: string;
}
/** English text of a template: fills {name} placeholders; "@code" values are replaced by that template. */
export function formatEnglish(code: MessageCode, args: MsgArgs): string {
  return CORE_MESSAGES[code].replace(/\{(\w+)\}/g, (whole, name: string) => {
    const v = args[name];
    if (v === undefined) return whole;
    if (typeof v === 'number') return v.toLocaleString('en-US');
    if (v.startsWith('@') && (v.slice(1) in CORE_MESSAGES)) return formatEnglish(v.slice(1) as MessageCode, args);
    return v;
  });
}
export function coded(code: MessageCode, args: MsgArgs = {}): Coded {
  return { code, args, message: formatEnglish(code, args) };
}
