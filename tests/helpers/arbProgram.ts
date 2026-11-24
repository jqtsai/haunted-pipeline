// Random always-terminating MIPS programs (design.md §9, "Program generator"; tasks.md 9.2a).
//
// Shape:
//   .data   w0..w15: one .word each (aligned), so lw/sw by label and by offset($s7) both work.
//   .text   main: la $s7, w0
//           items, each prefixed with a label F<i>:
//           F<n>: li $v0, 10 ; syscall
//           sub:  addu $t0, $t0, $t1 ; jr $ra
//
// Termination: branches only jump forward to a later F<i>; loops are bounded counters on $s6
// (bodies contain no branches); jal always calls `sub`, which returns. Registers $s6, $s7,
// $ra, $sp are never generated as destinations.
//
// Safe programs never fault: they use wrapping arithmetic, and divisors are forced odd
// (`ori $t9, rt, 1`). Unsafe programs (`unsafe: true`) add checked add/sub/addi and
// unguarded div, so they may stop with an overflow or divide-by-zero error.
import fc from 'fast-check';

const POOL = ['$t0', '$t1', '$t2', '$t3', '$s0'] as const;
const reg = fc.constantFrom(...POOL);
/** Destinations sometimes write $zero, to exercise the $zero invariant (P7). */
const dest = fc.oneof({ weight: 8, arbitrary: reg }, { weight: 1, arbitrary: fc.constant('$zero') });
const int32 = fc.integer({ min: -0x80000000, max: 0x7fffffff });
const imm16 = fc.integer({ min: -32768, max: 32767 });
const uimm16 = fc.integer({ min: 0, max: 0xffff });
const wordOffset = fc.integer({ min: 0, max: 15 }).map((k) => k * 4);
const byteOffset = fc.integer({ min: 0, max: 63 });
const wordLabel = fc.integer({ min: 0, max: 15 }).map((k) => `w${k}`);

/** A straight-line item: one or more source lines with no branch. */
const straight: fc.Arbitrary<string[]> = fc.oneof(
  fc.tuple(fc.constantFrom('addu', 'subu', 'and', 'or', 'xor', 'nor', 'slt', 'sltu', 'mul'), dest, reg, reg)
    .map(([op, d, a, b]) => [`${op} ${d}, ${a}, ${b}`]),
  fc.tuple(fc.constantFrom('addiu', 'slti', 'sltiu'), dest, reg, imm16).map(([op, d, a, i]) => [`${op} ${d}, ${a}, ${i}`]),
  fc.tuple(fc.constantFrom('andi', 'ori', 'xori'), dest, reg, uimm16).map(([op, d, a, i]) => [`${op} ${d}, ${a}, ${i}`]),
  fc.tuple(fc.constantFrom('sll', 'srl', 'sra'), dest, reg, fc.integer({ min: 0, max: 31 })).map(([op, d, a, s]) => [`${op} ${d}, ${a}, ${s}`]),
  fc.tuple(dest, uimm16).map(([d, i]) => [`lui ${d}, ${i}`]),
  fc.tuple(dest, int32).map(([d, v]) => [`li ${d}, ${v}`]),
  fc.tuple(dest, reg).map(([d, s]) => [`move ${d}, ${s}`]),
  fc.tuple(fc.constantFrom('mult', 'multu'), reg, reg).map(([op, a, b]) => [`${op} ${a}, ${b}`]),
  fc.tuple(fc.constantFrom('mfhi', 'mflo'), dest).map(([op, d]) => [`${op} ${d}`]),
  fc.tuple(fc.constantFrom('div3', 'rem3', 'div', 'divu'), dest, reg, reg).map(([op, d, a, b]) => {
    const guard = `ori $t9, ${b}, 1`;
    if (op === 'div3') return [guard, `div ${d}, ${a}, $t9`];
    if (op === 'rem3') return [guard, `rem ${d}, ${a}, $t9`];
    return [guard, `${op} ${a}, $t9`];
  }),
  fc.tuple(fc.constantFrom('lw', 'sw'), dest, wordOffset).map(([op, r, o]) => [`${op} ${r}, ${o}($s7)`]),
  fc.tuple(fc.constantFrom('lb', 'lbu', 'sb'), dest, byteOffset).map(([op, r, o]) => [`${op} ${r}, ${o}($s7)`]),
  fc.tuple(fc.constantFrom('lw', 'sw'), dest, wordLabel).map(([op, r, l]) => [`${op} ${r}, ${l}`]),
  fc.tuple(reg).map(([r]) => ['li $v0, 1', `move $a0, ${r}`, 'syscall']),
  fc.constant<string[]>(['li $v0, 11', 'li $a0, 32', 'syscall']),
  fc.constant<string[]>(['jal sub']),
  fc.constant<string[]>(['nop']),
);

const unsafeStraight: fc.Arbitrary<string[]> = fc.oneof(
  fc.tuple(fc.constantFrom('add', 'sub'), dest, reg, reg).map(([op, d, a, b]) => [`${op} ${d}, ${a}, ${b}`]),
  fc.tuple(dest, reg, imm16).map(([d, a, i]) => [`addi ${d}, ${a}, ${i}`]),
  fc.tuple(fc.constantFrom('div3', 'rem3', 'div'), dest, reg, reg).map(([op, d, a, b]) =>
    op === 'div' ? [`div ${a}, ${b}`] : [`${op === 'div3' ? 'div' : 'rem'} ${d}, ${a}, ${b}`]),
);

/** A forward branch; the target is chosen when the program is rendered. */
type BranchItem = { kind: 'branch'; render: (label: string) => string[]; pick: number };
type StraightItem = { kind: 'straight'; lines: string[] };
type LoopItem = { kind: 'loop'; count: number; body: string[][] };
type Item = BranchItem | StraightItem | LoopItem;

const branchItem: fc.Arbitrary<BranchItem> = fc.tuple(
  fc.oneof(
    fc.tuple(fc.constantFrom('beq', 'bne'), reg, reg).map(([op, a, b]) => (l: string) => [`${op} ${a}, ${b}, ${l}`]),
    fc.tuple(fc.constantFrom('blez', 'bgtz', 'bltz', 'bgez', 'beqz', 'bnez'), reg).map(([op, a]) => (l: string) => [`${op} ${a}, ${l}`]),
    fc.tuple(fc.constantFrom('blt', 'bgt', 'ble', 'bge'), reg, fc.oneof(reg, imm16.map(String), int32.map(String)))
      .map(([op, a, b]) => (l: string) => [`${op} ${a}, ${b}, ${l}`]),
    fc.constantFrom((l: string) => [`b ${l}`], (l: string) => [`j ${l}`]),
  ),
  fc.nat(),
).map(([render, pick]) => ({ kind: 'branch' as const, render, pick }));

function itemArb(unsafe: boolean): fc.Arbitrary<Item> {
  const line = unsafe ? fc.oneof({ weight: 4, arbitrary: straight }, { weight: 1, arbitrary: unsafeStraight }) : straight;
  return fc.oneof(
    { weight: 6, arbitrary: line.map((lines) => ({ kind: 'straight' as const, lines })) },
    { weight: 2, arbitrary: branchItem },
    {
      weight: 1,
      arbitrary: fc.tuple(fc.integer({ min: 1, max: 5 }), fc.array(line, { minLength: 1, maxLength: 5 }))
        .map(([count, body]) => ({ kind: 'loop' as const, count, body })),
    },
  );
}

function render(words: number[], items: Item[]): string {
  const n = items.length;
  const out: string[] = ['.data'];
  words.forEach((w, k) => out.push(`w${k}: .word ${w}`));
  out.push('.text', 'main:', '  la $s7, w0');
  items.forEach((item, i) => {
    let lines: string[];
    if (item.kind === 'straight') lines = item.lines;
    else if (item.kind === 'branch') lines = item.render(`F${i + 1 + (item.pick % (n - i))}`);
    else lines = [`li $s6, ${item.count}`, `P${i}: ${item.body.flat()[0]}`, ...item.body.flat().slice(1), 'addiu $s6, $s6, -1', `bgtz $s6, P${i}`];
    out.push(`F${i}: ${lines[0]}`, ...lines.slice(1).map((l) => `  ${l}`));
  });
  out.push(`F${n}: li $v0, 10`, '  syscall', 'sub: addu $t0, $t0, $t1', '  jr $ra');
  return out.join('\n');
}

export function arbProgram(opts: { unsafe?: boolean; maxItems?: number } = {}): fc.Arbitrary<string> {
  return fc
    .tuple(fc.array(int32, { minLength: 16, maxLength: 16 }), fc.array(itemArb(opts.unsafe ?? false), { maxLength: opts.maxItems ?? 30 }))
    .map(([words, items]) => render(words, items));
}
