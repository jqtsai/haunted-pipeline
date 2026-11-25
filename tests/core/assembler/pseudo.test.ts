import { describe, expect, it } from 'vitest';
import { parse, type InstrStatement } from '../../../src/core/assembler/parser';
import { expand, splitSigned, splitUnsigned, type InstrTemplate } from '../../../src/core/assembler/pseudo';
import { registerName } from '../../../src/core/isa';

function stmt(src: string): InstrStatement {
  const r = parse(src);
  expect(r.errors).toEqual([]);
  const s = r.statements.find((x): x is InstrStatement => x.kind === 'instr');
  if (s === undefined) throw new Error('no instruction');
  return s;
}

/** Renders templates as MIPS text so expansions read like the design table. */
function show(t: InstrTemplate): string {
  const r = (n: number | undefined) => registerName(n!);
  const imm = t.ref ? `${t.ref.kind}(${t.ref.name})` : String(t.imm);
  switch (t.op) {
    case 'sll': case 'srl': case 'sra': return `${t.op} ${r(t.rd)},${r(t.rt)},${t.shamt}`;
    case 'addu': case 'slt': case 'add': case 'mul': return `${t.op} ${r(t.rd)},${r(t.rs)},${r(t.rt)}`;
    case 'break': return 'break';
    case 'addiu': case 'ori': case 'addi': case 'andi': case 'slti': return `${t.op} ${r(t.rt)},${r(t.rs)},${imm}`;
    case 'lui': return `lui ${r(t.rt)},${imm}`;
    case 'beq': case 'bne': return `${t.op} ${r(t.rs)},${r(t.rt)},${imm}`;
    case 'blez': case 'bgtz': case 'bltz': case 'bgez': return `${t.op} ${r(t.rs)},${imm}`;
    case 'div': case 'divu': case 'mult': case 'multu': return `${t.op} ${r(t.rs)},${r(t.rt)}`;
    case 'mfhi': case 'mflo': return `${t.op} ${r(t.rd)}`;
    case 'jr': return `jr ${r(t.rs)}`;
    case 'j': case 'jal': return `${t.op} ${imm}`;
    case 'syscall': return 'syscall';
    default: return `${t.op} ${r(t.rt)},${imm}(${r(t.rs)})`;
  }
}

function exp(src: string): string[] {
  const r = expand(stmt(src));
  if (!r.ok) throw new Error(r.error.message);
  return r.templates.map(show);
}

function expErr(src: string): [number, number, string] {
  const r = expand(stmt(src));
  if (r.ok) throw new Error('expected an error');
  return [r.error.line, r.error.column, r.error.message];
}

describe('pseudo-instruction expansion (design.md §4 table)', () => {
  it('nop, move, b', () => {
    expect(exp('nop')).toEqual(['sll $zero,$zero,0']);
    expect(exp('move $t0, $t1')).toEqual(['addu $t0,$zero,$t1']);
    expect(exp('b done')).toEqual(['bgez $zero,branch(done)']); // MARS PseudoOps.txt
  });

  it('li: signed 16-bit, unsigned 16-bit and 32-bit (via $at)', () => {
    expect(exp('li $t0, -5')).toEqual(['addiu $t0,$zero,-5']);
    expect(exp('li $t0, 32767')).toEqual(['addiu $t0,$zero,32767']);
    expect(exp('li $t0, 0xffff')).toEqual(['ori $t0,$zero,65535']);
    expect(exp('li $t0, 0x12345678')).toEqual(['lui $at,4660', 'ori $t0,$at,22136']);
    expect(exp('li $t0, -40000')).toEqual(['lui $at,65535', 'ori $t0,$at,25536']);
    // 0xffffffff is written as an unsigned literal, so it does not fit 16 bits and takes lui + ori.
    expect(exp('li $t0, 0xffffffff')).toEqual(['lui $at,65535', 'ori $t0,$at,65535']);
  });

  it('la uses $at like MARS', () => {
    expect(exp('la $a0, msg')).toEqual(['lui $at,hi(msg)', 'ori $a0,$at,lo(msg)']);
  });

  it('beqz and bnez', () => {
    expect(exp('beqz $t0, L')).toEqual(['beq $t0,$zero,branch(L)']);
    expect(exp('bnez $t0, L')).toEqual(['bne $t0,$zero,branch(L)']);
  });

  it('blt, bgt, ble, bge with a register second operand', () => {
    expect(exp('blt $t0, $t1, L')).toEqual(['slt $at,$t0,$t1', 'bne $at,$zero,branch(L)']);
    expect(exp('bgt $t0, $t1, L')).toEqual(['slt $at,$t1,$t0', 'bne $at,$zero,branch(L)']);
    expect(exp('ble $t0, $t1, L')).toEqual(['slt $at,$t1,$t0', 'beq $at,$zero,branch(L)']);
    expect(exp('bge $t0, $t1, L')).toEqual(['slt $at,$t0,$t1', 'beq $at,$zero,branch(L)']);
  });

  it('blt, bgt, ble, bge with a 16-bit or 32-bit immediate second operand (MARS PseudoOps.txt)', () => {
    expect(exp('blt $t0, 10, L')).toEqual(['slti $at,$t0,10', 'bne $at,$zero,branch(L)']);
    expect(exp('bge $t0, -3, L')).toEqual(['slti $at,$t0,-3', 'beq $at,$zero,branch(L)']);
    expect(exp('bgt $t0, 10, L')).toEqual(['addi $at,$zero,10', 'slt $at,$at,$t0', 'bne $at,$zero,branch(L)']);
    expect(exp('ble $t0, 10, L')).toEqual(['addi $at,$t0,-1', 'slti $at,$at,10', 'bne $at,$zero,branch(L)']);
    // 32 bits: lui + ori into $at, then slt $at, rs, $at; bgt and ble compare with the immediate + 1.
    expect(exp('ble $t0, 0xffff, L')).toEqual(['lui $at,1', 'ori $at,$at,0', 'slt $at,$t0,$at', 'bne $at,$zero,branch(L)']);
    expect(exp('bgt $t0, 0xffff, L')).toEqual(['lui $at,1', 'ori $at,$at,0', 'slt $at,$t0,$at', 'beq $at,$zero,branch(L)']);
    expect(exp('bge $t0, 0x10000, L')).toEqual(['lui $at,1', 'ori $at,$at,0', 'slt $at,$t0,$at', 'beq $at,$zero,branch(L)']);
    expect(exp('blt $t0, 0x10000, L')).toEqual(['lui $at,1', 'ori $at,$at,0', 'slt $at,$t0,$at', 'bne $at,$zero,branch(L)']);
  });

  it('3-operand div and rem; 2-operand div stays real', () => {
    // MARS: a zero check that branches over a break, then div and mflo/mfhi.
    expect(exp('div $t0, $t1, $t2')).toEqual(['bne $t2,$zero,1', 'break', 'div $t1,$t2', 'mflo $t0']);
    expect(exp('rem $t0, $t1, $t2')).toEqual(['bne $t2,$zero,1', 'break', 'div $t1,$t2', 'mfhi $t0']);
    expect(exp('div $t1, $t2')).toEqual(['div $t1,$t2']);
    // With an immediate: no check (MARS).
    expect(exp('div $t0, $t1, 7')).toEqual(['addi $at,$zero,7', 'div $t1,$at', 'mflo $t0']);
    expect(exp('rem $t0, $t1, 100000')).toEqual(['lui $at,1', 'ori $at,$at,34464', 'div $t1,$at', 'mfhi $t0']);
    expect(exp('mul $t0, $t1, -3')).toEqual(['addi $at,$zero,-3', 'mul $t0,$t1,$at']);
  });

  it('load/store addressing forms', () => {
    expect(exp('lw $t0, 8($sp)')).toEqual(['lw $t0,8($sp)']);
    expect(exp('sw $t0, ($a0)')).toEqual(['sw $t0,0($a0)']);
    expect(exp('lw $t0, value')).toEqual(['lui $at,hiAdj(value)', 'lw $t0,loMem(value)($at)']);
    expect(exp('sb $t0, buf($t1)')).toEqual(['lui $at,hiAdj(buf)', 'addu $at,$at,$t1', 'sb $t0,loMem(buf)($at)']);
    expect(exp('lw $t0, 100')).toEqual(['lw $t0,100($zero)']);
    // MARS: a 16-bit unsigned address or offset goes through ori $at; 32 bits through lui $at (hi adjusted).
    expect(exp('lw $t0, 40000')).toEqual(['ori $at,$zero,40000', 'lw $t0,0($at)']);
    expect(exp('sw $t0, 40000($t1)')).toEqual(['ori $at,$zero,40000', 'addu $at,$at,$t1', 'sw $t0,0($at)']);
    expect(exp('lw $t0, 0x10010000')).toEqual(['lui $at,4097', 'lw $t0,0($at)']);
    expect(exp('lb $t0, 100000($t1)')).toEqual(['lui $at,2', 'addu $at,$at,$t1', 'lb $t0,-31072($at)']);
    // MARS has no 16-bit offset form for the pseudo names l.d, s.d, l.s, s.s (PseudoOps.txt): lui + addu.
    const fp = (src: string) => { const r = expand(stmt(src)); if (!r.ok) throw new Error(r.error.message); return r.templates.map((t) => t.op); };
    expect(fp('l.d $f2, 8($t0)')).toEqual(['lui', 'addu', 'ldc1']);
    expect(fp('ldc1 $f2, 8($t0)')).toEqual(['ldc1']);
    expect(fp('s.s $f1, ($t0)')).toEqual(['swc1']);
  });

  it('tags every expansion with the source line and pseudo text; real instructions are untagged', () => {
    const r = expand(stmt('\n\n  blt $t0, 5, loop  # c'));
    expect(r.ok && r.templates.every((t) => t.line === 3 && t.fromPseudo === 'blt $t0, 5, loop')).toBe(true);
    const real = expand(stmt('add $t0, $t1, $t2'));
    expect(real.ok && real.templates[0]!.fromPseudo).toBeUndefined();
  });

  it('accepts the real instructions added by the steering update', () => {
    expect(exp('mul $t0, $t1, $t2')).toEqual(['mul $t0,$t1,$t2']);
    expect(exp('mult $t0, $t1')).toEqual(['mult $t0,$t1']);
    expect(exp('mflo $v0')).toEqual(['mflo $v0']);
    expect(exp('blez $a0, base')).toEqual(['blez $a0,branch(base)']);
    expect(exp('bgez $a0, base')).toEqual(['bgez $a0,branch(base)']);
    expect(exp('jal fact')).toEqual(['jal jump(fact)']);
  });
});

describe('operand errors', () => {
  it('reports wrong operand counts, kinds and ranges at the right column', () => {
    expect(expErr('add $t0, $t1')).toEqual([1, 1, 'add expects 3 operands, found 2']);
    expect(expErr('jr $ra, $t0')).toEqual([1, 9, 'jr expects 1 operand, found 2']);
    expect(expErr('add $t0, $t1, 5')).toEqual([1, 15, 'The third operand of add must be a register']);
    expect(expErr('addi $t0, $t1, 40000')).toEqual([1, 16, 'Immediate 40000 does not fit in 16 bits (signed range -32768 to 32767)']);
    expect(expErr('ori $t0, $t1, -1')).toEqual([1, 15, 'Immediate -1 does not fit in 16 bits (unsigned range 0 to 65535)']);
    expect(expErr('sll $t0, $t1, 32')).toEqual([1, 15, 'Shift amount 32 must be 0 to 31']);
    expect(expErr('lw $t0, 0x100000000($sp)')).toEqual([1, 9, 'Offset 0x100000000 does not fit in 32 bits']);
    expect(expErr('li $t0, 0x100000000')).toEqual([1, 9, 'Immediate 0x100000000 does not fit in 32 bits']);
    expect(expErr('beq $t0, $t1, 8')).toEqual([1, 15, 'The third operand of beq must be a label']);
    expect(expErr('blt $t0, L, L')).toEqual([1, 10, 'The second operand of blt must be a register or an immediate value']);
    expect(expErr('rem $t0, $t1')).toEqual([1, 1, 'rem expects 3 operands, found 2']);
  });

  it('reports unknown mnemonics', () => {
    expect(expErr('  frob $t0')).toEqual([1, 3, 'Unknown instruction "frob"']);
  });
});

describe('address splitting', () => {
  it('signed split adds 1 to hi when the low half has bit 15 set', () => {
    expect(splitSigned(0x10017fff)).toEqual({ hi: 0x1001, lo: 0x7fff });
    expect(splitSigned(0x10018000)).toEqual({ hi: 0x1002, lo: -0x8000 });
    expect(splitSigned(0x1001ffff)).toEqual({ hi: 0x1002, lo: -1 });
    expect(splitSigned(0xffff8000)).toEqual({ hi: 0x0000, lo: -0x8000 });
  });

  it('unsigned split never adjusts', () => {
    expect(splitUnsigned(0x1001ffff)).toEqual({ hi: 0x1001, lo: 0xffff });
    expect(splitUnsigned(-1)).toEqual({ hi: 0xffff, lo: 0xffff });
  });
});
