// P2 (design.md §9; tasks.md 6.3): a valid program with one injected bad token on line k
// reports an error on line k. (R3.1)
// P6 (design.md §9; tasks.md 6.4): branch and jump targets resolve so that
// target = (pc + 4) + offset * 4 and point at the labeled instruction, for any label
// distance and any mix of expansion sizes in between. (R1.11, R2.7)
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { assemble, type Program } from '../../../src/core/assembler';
import { lexLine } from '../../../src/core/assembler/lexer';

function ok(src: string): Program {
  const r = assemble(src);
  if (!r.ok) throw new Error(`${src}\n${JSON.stringify(r.errors)}`);
  return r.program;
}

// A course-style program written for this test (not course homework). Every line is valid.
const SAMPLE = `# sum an array and print the result
        .data
arr:    .word 3, -1, 4, 1, -5, 9
n:      .word 6
msg:    .asciiz "sum = "
        .align 2
buf:    .space 16
        .text
        .globl main
main:   la    $a0, msg
        li    $v0, 4
        syscall
        la    $t0, arr
        lw    $t1, n
        move  $t2, $zero
loop:   blez  $t1, done
        lw    $t3, 0($t0)
        add   $t2, $t2, $t3
        addiu $t0, $t0, 4
        addi  $t1, $t1, -1
        bnez  $t1, loop
done:   sw    $t2, buf($zero)
        bgt   $t2, 100, big
        ble   $t2, $t1, small
big:    mul   $t4, $t2, $t2
small:  div   $t5, $t2, $t1
        rem   $t6, $t2, $t1
        move  $a0, $t2
        li    $v0, 1
        syscall
        jal   helper
        li    $v0, 10
        syscall
helper: sll   $t7, $t2, 2
        jr    $ra
`;

type Mutation = 'mnemonic' | 'register' | 'label';

/** Applies one mutation to a line if it has a matching token. Returns null if not applicable. */
function mutate(line: string, kind: Mutation, nth: number): string | null {
  const toks = lexLine(line, 1);
  let i = 0;
  // Skip leading labels.
  while (toks[i]?.kind === 'ident' && toks[i + 1]?.kind === 'colon') i += 2;
  const head = toks[i];
  if (head === undefined || head.kind !== 'ident' || head.text.startsWith('.')) return null;
  const replaceAt = (col: number, len: number, text: string) => line.slice(0, col - 1) + text + line.slice(col - 1 + len);
  if (kind === 'mnemonic') return replaceAt(head.column, head.text.length, 'frobnicate');
  const candidates = toks.slice(i + 1).filter((t) =>
    kind === 'register' ? t.kind === 'register' : t.kind === 'ident',
  );
  if (candidates.length === 0) return null;
  const t = candidates[nth % candidates.length]!;
  return replaceAt(t.column, t.text.length, kind === 'register' ? '$t99' : 'no_such_label');
}

/** Straight-line generated programs: every line valid, with labels to reference. */
const genLine = fc.oneof(
  fc.constantFrom('add $t0, $t1, $t2', 'addi $s0, $s0, -3', 'lw $t1, 4($sp)', 'sw $t2, x', 'la $a0, x',
    'li $t3, 0x12345678', 'beq $t0, $t1, L1', 'blt $t0, 7, L2', 'j L1', 'mflo $t4', 'div $t0, $t1, $t2',
    'bltz $a1, L2', 'srl $t0, $t1, 3', 'jr $ra', 'syscall', 'nop', 'lb $t5, x($t6)', 'jal L2'),
);
const genProgram = fc.array(genLine, { minLength: 1, maxLength: 25 }).map(
  (lines) => `.data\nx: .word 0\n.text\nL1: nop\n${lines.join('\n')}\nL2: nop`,
);

function assertErrorOnLine(src: string, k: number, kind: Mutation, nth: number): void {
  const lines = src.split('\n');
  const mutated = mutate(lines[k - 1]!, kind, nth);
  fc.pre(mutated !== null);
  lines[k - 1] = mutated!;
  const r = assemble(lines.join('\n'));
  expect(r.ok, lines.join('\n')).toBe(false);
  if (!r.ok) expect(r.errors.map((e) => e.line), lines[k - 1]).toContain(k);
}

describe('P2: an injected bad token is reported on its own line', () => {
  it('the sample program assembles unmodified', () => {
    expect(assemble(SAMPLE).ok).toBe(true);
  });

  it('for the course-style sample program', () => {
    const count = SAMPLE.split('\n').length;
    fc.assert(
      fc.property(
        fc.integer({ min: 1, max: count }),
        fc.constantFrom<Mutation>('mnemonic', 'register', 'label'),
        fc.nat(5),
        (k, kind, nth) => assertErrorOnLine(SAMPLE, k, kind, nth),
      ),
      { numRuns: 400 },
    );
  });

  it('for generated programs', () => {
    fc.assert(
      fc.property(
        genProgram,
        fc.nat(1000),
        fc.constantFrom<Mutation>('mnemonic', 'register', 'label'),
        fc.nat(5),
        (src, pick, kind, nth) => {
          expect(assemble(src).ok).toBe(true);
          const count = src.split('\n').length;
          assertErrorOnLine(src, 1 + (pick % count), kind, nth);
        },
      ),
      { numRuns: 300 },
    );
  });
});

// Fillers with expansion sizes 1, 2 and 3 and no control flow of their own.
const filler = fc.constantFrom('nop', 'addu $t0, $t1, $t2', 'li $t0, 0x12345678', 'lw $t1, x', 'sb $t2, x($t3)', 'la $a0, x', 'div $t0, $t1, $t2');
const branchForm = fc.constantFrom(
  'beq $t0, $t1, T', 'bne $t0, $zero, T', 'blez $t0, T', 'bgtz $t0, T', 'bltz $t0, T', 'bgez $t0, T',
  'beqz $t0, T', 'bnez $t0, T', 'b T', 'blt $t0, $t1, T', 'bgt $t0, 5, T', 'ble $t0, 0x10000, T', 'bge $t0, -1, T',
  'j T', 'jal T',
);
const BRANCH_OPS = new Set(['beq', 'bne', 'blez', 'bgtz', 'bltz', 'bgez']);

describe('P6: branch and jump targets', () => {
  it('resolve to the labeled instruction for any distance and expansion mix', () => {
    fc.assert(
      fc.property(
        fc.array(filler, { maxLength: 120 }),
        fc.array(fc.tuple(fc.nat(), branchForm), { minLength: 1, maxLength: 6 }),
        fc.nat(),
        (fillers, branches, labelPick) => {
          // Build the text: fillers with branches inserted, and label T before one item.
          const items: string[] = [...fillers];
          for (const [pos, b] of branches) items.splice(pos % (items.length + 1), 0, b);
          const labelAt = labelPick % (items.length + 1);
          const body = items.map((s, i) => (i === labelAt ? `T: ${s}` : s));
          if (labelAt === items.length) body.push('T: nop');
          const src = `.data\nx: .word 0\n.text\n${body.join('\n')}`;
          const p = ok(src);

          const target = p.labels.get('T')!;
          const labeledLine = 4 + labelAt; // .data, x:, .text occupy lines 1-3
          const first = p.text.find((i) => i.pc === target);
          expect(first?.line).toBe(labeledLine);
          // The first instruction at T is the first of its line's expansion.
          expect(p.text.filter((i) => i.line === labeledLine)[0]!.pc).toBe(target);

          let seen = 0;
          for (const ins of p.text) {
            // The div/rem expansion has its own zero-check branch over a break (MARS); it does not target T.
            if (BRANCH_OPS.has(ins.op) && /^(div|rem)\b/.test(ins.fromPseudo ?? '')) {
              expect(ins.imm).toBe(1);
            } else if (BRANCH_OPS.has(ins.op)) {
              seen += 1;
              expect(ins.pc + 4 + ins.imm! * 4).toBe(target);
            } else if (ins.op === 'j' || ins.op === 'jal') {
              seen += 1;
              expect(ins.target).toBe(target);
            }
          }
          expect(seen).toBe(branches.length);
          // Addresses are consecutive words.
          p.text.forEach((ins, i) => expect(ins.pc).toBe(p.textBase + 4 * i));
        },
      ),
      { numRuns: 300 },
    );
  });
});
