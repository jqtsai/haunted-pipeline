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

// v4: floating-point items (opts.fp). Data adds d0..d7 (.double) and s0..s7 (.float); $s5 holds the
// address of d0. add.s is left out of safe programs because MARS reports an infinite add.s result as an
// overflow (see fpu.ts); it is part of the unsafe set.
const fd = fc.constantFrom('$f0', '$f2', '$f4', '$f6');
const fsReg = fc.constantFrom('$f0', '$f1', '$f2', '$f3', '$f5', '$f7');
const dLabel = fc.integer({ min: 0, max: 7 }).map((k) => `d${k}`);
const sLabel = fc.integer({ min: 0, max: 7 }).map((k) => `s${k}`);
const fpStraight: fc.Arbitrary<string[]> = fc.oneof(
  fc.tuple(fc.constantFrom('l.d', 's.d'), fd, dLabel).map(([op, f, l]) => [`${op} ${f}, ${l}`]),
  fc.tuple(fc.constantFrom('ldc1', 'sdc1'), fd, fc.integer({ min: 0, max: 7 })).map(([op, f, k]) => [`${op} ${f}, ${k * 8}($s5)`]),
  fc.tuple(fc.constantFrom('l.s', 's.s', 'lwc1', 'swc1'), fsReg, sLabel).map(([op, f, l]) => [`${op} ${f}, ${l}`]),
  fc.tuple(fc.constantFrom('add.d', 'sub.d', 'mul.d', 'div.d'), fd, fd, fd).map(([op, a, b, c]) => [`${op} ${a}, ${b}, ${c}`]),
  fc.tuple(fc.constantFrom('sub.s', 'mul.s', 'div.s'), fsReg, fsReg, fsReg).map(([op, a, b, c]) => [`${op} ${a}, ${b}, ${c}`]),
  fc.tuple(fc.constantFrom('abs.d', 'neg.d', 'mov.d', 'sqrt.d'), fd, fd).map(([op, a, b]) => [`${op} ${a}, ${b}`]),
  fc.tuple(fc.constantFrom('abs.s', 'neg.s', 'mov.s', 'sqrt.s', 'cvt.s.w', 'cvt.w.s', 'trunc.w.s', 'round.w.s', 'ceil.w.s', 'floor.w.s'), fsReg, fsReg)
    .map(([op, a, b]) => [`${op} ${a}, ${b}`]),
  fc.tuple(fc.constantFrom('cvt.d.s', 'cvt.d.w'), fd, fsReg).map(([op, a, b]) => [`${op} ${a}, ${b}`]),
  fc.tuple(fc.constantFrom('cvt.s.d', 'cvt.w.d', 'trunc.w.d', 'round.w.d', 'ceil.w.d', 'floor.w.d'), fsReg, fd).map(([op, a, b]) => [`${op} ${a}, ${b}`]),
  fc.tuple(fc.constantFrom('mtc1', 'mfc1'), reg, fsReg).map(([op, r, f]) => [`${op} ${r}, ${f}`]),
  fc.tuple(fc.constantFrom('c.eq.d', 'c.lt.d', 'c.le.d'), fd, fd).map(([op, a, b]) => [`${op} ${a}, ${b}`]),
  fc.tuple(fc.constantFrom('c.eq.s', 'c.lt.s', 'c.le.s'), fsReg, fsReg).map(([op, a, b]) => [`${op} ${a}, ${b}`]),
  fd.map((f) => [`mov.d $f12, ${f}`, 'li $v0, 3', 'syscall']),
  fsReg.map((f) => [`mov.s $f12, ${f}`, 'li $v0, 2', 'syscall']),
);
const fpUnsafe: fc.Arbitrary<string[]> = fc.tuple(fsReg, fsReg, fsReg).map(([a, b, c]) => [`add.s ${a}, ${b}, ${c}`]);
const fpBranch: fc.Arbitrary<(l: string) => string[]> = fc.tuple(fc.constantFrom('bc1t', 'bc1f'), fc.constantFrom('c.lt.d $f0, $f2', 'c.eq.s $f1, $f3', 'c.le.d $f4, $f6'))
  .map(([op, cmp]) => (l: string) => [cmp, `${op} ${l}`]);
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

function itemArb(unsafe: boolean, fp: boolean): fc.Arbitrary<Item> {
  const intLine = unsafe ? fc.oneof({ weight: 4, arbitrary: straight }, { weight: 1, arbitrary: unsafeStraight }) : straight;
  const fpLine = unsafe ? fc.oneof({ weight: 6, arbitrary: fpStraight }, { weight: 1, arbitrary: fpUnsafe }) : fpStraight;
  const line = fp ? fc.oneof({ weight: 1, arbitrary: intLine }, { weight: 2, arbitrary: fpLine }) : intLine;
  const branch = fp
    ? fc.oneof(branchItem, fc.tuple(fpBranch, fc.nat()).map(([render, pick]) => ({ kind: 'branch' as const, render, pick })))
    : branchItem;
  return fc.oneof(
    { weight: 6, arbitrary: line.map((lines) => ({ kind: 'straight' as const, lines })) },
    { weight: 2, arbitrary: branch },
    {
      weight: 1,
      arbitrary: fc.tuple(fc.integer({ min: 1, max: 5 }), fc.array(line, { minLength: 1, maxLength: 5 }))
        .map(([count, body]) => ({ kind: 'loop' as const, count, body })),
    },
  );
}

/** FP data: finite doubles and floats written as decimal literals. */
const fpData = fc.tuple(
  fc.array(fc.double({ min: -1e6, max: 1e6, noNaN: true, noDefaultInfinity: true }), { minLength: 8, maxLength: 8 }),
  fc.array(fc.float({ min: -1e4, max: 1e4, noNaN: true, noDefaultInfinity: true }), { minLength: 8, maxLength: 8 }),
);
function render(words: number[], items: Item[], fp: [number[], number[]] | null = null): string {
  const n = items.length;
  const out: string[] = ['.data'];
  words.forEach((w, k) => out.push(`w${k}: .word ${w}`));
  if (fp !== null) {
    // String(-0) is "0"; keep the sign so the literal is the same value.
    const lit = (v: number): string => (Object.is(v, -0) ? '-0.0' : /[.e]/.test(String(v)) ? String(v) : `${v}.0`);
    fp[0].forEach((v, k) => out.push(`d${k}: .double ${lit(v)}`));
    fp[1].forEach((v, k) => out.push(`s${k}: .float ${lit(v)}`));
  }
  out.push('.text', 'main:', '  la $s7, w0');
  if (fp !== null) out.push('  la $s5, d0');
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

export function arbProgram(opts: { unsafe?: boolean; maxItems?: number; fp?: boolean } = {}): fc.Arbitrary<string> {
  const fp = opts.fp ?? false;
  return fc
    .tuple(
      fc.array(int32, { minLength: 16, maxLength: 16 }),
      fc.array(itemArb(opts.unsafe ?? false, fp), { maxLength: opts.maxItems ?? 30 }),
      fp ? fpData : fc.constant(null),
    )
    .map(([words, items, data]) => render(words, items, data));
}
