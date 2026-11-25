// Library side of `npm run mars-diff` (v4 R3.7): our simulator, the example programs and the program
// generator, bundled by scripts/mars-diff.mjs with esbuild. Not part of the app or of npm test.
import fc from 'fast-check';
import { assemble } from '../../src/core/assembler';
import { Machine } from '../../src/core/cpu/machine';
import { CHALLENGES } from '../../src/examples/challenges';
import { arbProgram } from '../../tests/helpers/arbProgram';

export interface OurRun {
  ok: boolean;
  assembly: string | null;
  status: string;
  error: string | null;
  console: string;
  regs: number[];
  fp: number[];
  exitCode: number | null;
}
export function runOurs(source: string, input: string[], delayed = false): OurRun {
  const a = assemble(source, { delayedBranching: delayed });
  if (!a.ok) {
    const e = a.errors[0]!;
    return { ok: false, assembly: `line ${e.line}: ${e.message}`, status: 'assembly-error', error: null, console: '', regs: [], fp: [], exitCode: null };
  }
  const m = new Machine(a.program, { input, delayedBranching: delayed });
  m.run();
  return {
    ok: m.status === 'exited',
    assembly: null,
    status: m.status,
    error: m.error === null ? null : `line ${m.error.line}: ${m.error.message}`,
    console: m.consoleText,
    regs: m.registers.values().slice(0, 32),
    fp: m.fpRegisters.values(),
    exitCode: m.exitCode,
  };
}
/** HI and LO cannot be printed by the MARS command line, so generated programs copy them to $k0/$k1 before exiting. */
function withHiLo(src: string): string {
  const i = src.lastIndexOf(': li $v0, 10\n  syscall');
  return i < 0 ? src : `${src.slice(0, i)}: mfhi $k0\n  mflo $k1\n  li $v0, 10\n  syscall${src.slice(i + ': li $v0, 10\n  syscall'.length)}`;
}
const TRANSFERS = /^(\s*\w+:)?\s*(beq|bne|blez|bgtz|bltz|bgez|beqz|bnez|blt|bgt|ble|bge|b|j|jal|jr|bc1t|bc1f)\b/;
export const withDelayNops = (src: string): string =>
  src.split('\n').flatMap((l) => (TRANSFERS.test(l) ? [l, '  nop'] : [l])).join('\n');
/** Deterministic programs from arbProgram: `n` integer-only, `n` with floating point, `d` with delay-slot nops, `d` unsafe (may stop with an overflow or divide by zero). */
export function generated(seed: number, n: number, d: number): { name: string; source: string; delayed: boolean }[] {
  const ints = fc.sample(arbProgram({ maxItems: 30 }), { numRuns: n, seed });
  const fps = fc.sample(arbProgram({ maxItems: 30, fp: true }), { numRuns: n, seed: seed + 1 });
  const dels = fc.sample(arbProgram({ maxItems: 30, fp: true }), { numRuns: d, seed: seed + 2 });
  const unsafe = fc.sample(arbProgram({ maxItems: 30, fp: true, unsafe: true }), { numRuns: d, seed: seed + 3 });
  return [
    ...ints.map((s, i) => ({ name: `generated int #${i + 1}`, source: withHiLo(s), delayed: false })),
    ...fps.map((s, i) => ({ name: `generated fp #${i + 1}`, source: withHiLo(s), delayed: false })),
    ...dels.map((s, i) => ({ name: `generated delayed #${i + 1}`, source: withDelayNops(withHiLo(s)), delayed: true })),
    ...unsafe.map((s, i) => ({ name: `generated unsafe #${i + 1}`, source: withHiLo(s), delayed: false })),
  ];
}
export const challengePrograms = (): { name: string; source: string }[] =>
  CHALLENGES.flatMap((c) => [{ name: `challenge ${c.id}`, source: c.source }, { name: `challenge ${c.id} (solution)`, source: c.reference }]);
