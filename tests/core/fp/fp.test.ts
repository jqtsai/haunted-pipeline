// v4 R2: floating point, unit tests (assembler, CPU, syscalls, the moving-average program).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { assemble } from '../../../src/core/assembler';
import { Machine } from '../../../src/core/cpu/machine';
import { javaDoubleToString, javaFloatToString } from '../../../src/core/cpu/javaFormat';
import { fpReg } from '../../../src/core/isa';
import { simulatePipeline } from '../../../src/core/pipeline';
import { assembleOk, runSource } from '../../helpers/run';

const EXIT = '\nli $v0, 10\nsyscall';
const errorsOf = (src: string) => {
  const r = assemble(src);
  return r.ok ? [] : r.errors;
};

describe('FP assembler (R2.1 to R2.3, R2.9)', () => {
  it('accepts every FP mnemonic of the subset', () => {
    const src = `.data
d: .double 1.5, -2.25e3
f: .float 0.5, 3
.text
main: l.d $f2, d
s.d $f2, d
l.s $f1, f
s.s $f1, f
lwc1 $f3, 0($t0)
swc1 $f3, 0($t0)
ldc1 $f4, 0($t0)
sdc1 $f4, 0($t0)
mtc1 $t0, $f5
mfc1 $t1, $f5
${['add', 'sub', 'mul', 'div'].flatMap((o) => [`${o}.s $f0, $f1, $f3`, `${o}.d $f0, $f2, $f4`]).join('\n')}
${['abs', 'neg', 'mov', 'sqrt'].flatMap((o) => [`${o}.s $f0, $f1`, `${o}.d $f0, $f2`]).join('\n')}
cvt.s.d $f1, $f2
cvt.s.w $f1, $f3
cvt.d.s $f2, $f1
cvt.d.w $f2, $f1
cvt.w.s $f1, $f3
cvt.w.d $f1, $f2
${['trunc', 'round', 'ceil', 'floor'].flatMap((o) => [`${o}.w.s $f1, $f3`, `${o}.w.d $f1, $f2`]).join('\n')}
${['eq', 'lt', 'le'].flatMap((c) => [`c.${c}.s $f1, $f3`, `c.${c}.d $f2, $f4`, `c.${c}.d 3, $f2, $f4`]).join('\n')}
bc1t main
bc1f 3, main${EXIT}`;
    expect(errorsOf(src)).toEqual([]);
  });

  it('never produces the old "not supported" error', () => {
    for (const line of ['l.d $f0, 0($t0)', 'mtc1 $t0, $f12', 'add.d $f0, $f2, $f4', 'bc1t done', 'li.s $f0, 1.5']) {
      for (const e of errorsOf(`.text\nmain: nop\n${line}\ndone: nop`)) expect(e.message).not.toMatch(/not supported/i);
    }
  });

  it('rejects an odd register in a double operation with line, column and "even-numbered register"', () => {
    expect(errorsOf('main: add.d $f0, $f3, $f4')).toMatchObject([
      { line: 1, column: 18, message: 'add.d needs an even-numbered register for a double, found $f3' },
    ]);
    expect(errorsOf('l.d $f1, 0($sp)')[0]!.message).toMatch(/even-numbered register/);
    expect(errorsOf('cvt.d.s $f2, $f1')).toEqual([]); // the single source may be odd
    expect(errorsOf('cvt.s.d $f1, $f3')[0]).toMatchObject({ column: 14 });
  });

  it('reports an integer register where an FP register is needed, and the reverse', () => {
    expect(errorsOf('add.s $t0, $f1, $f2')[0]!.message).toMatch(/floating-point register/);
    expect(errorsOf('addu $f1, $t0, $t1')[0]!.message).toMatch(/must be a register/);
    expect(errorsOf('c.eq.s 9, $f0, $f1')[0]!.message).toMatch(/Condition code 9 must be 0 to 7/);
  });

  it('keeps $fp the frame pointer', () => {
    expect(errorsOf('move $fp, $sp')).toEqual([]);
  });

  it('lays out .float at 4 and .double at 8 bytes, little-endian (R2.2)', () => {
    const p = assembleOk('.data\nb: .byte 1\nf: .float 1.5\nc: .byte 2\nd: .double -2.5, 1e300\n.text\nnop');
    expect(p.labels.get('f')! - p.data.base).toBe(4);
    expect(p.labels.get('d')! - p.data.base).toBe(16);
    const view = new DataView(p.data.bytes.buffer, p.data.bytes.byteOffset);
    expect(view.getFloat32(4, true)).toBe(1.5);
    expect(view.getFloat64(16, true)).toBe(-2.5);
    expect(view.getFloat64(24, true)).toBe(1e300);
  });
});

describe('FP execution (R2.4, R2.5, R2.7)', () => {
  it('prints floats and doubles with Java text (syscalls 2 and 3)', () => {
    const m = runSource(`.data
d: .double 0.1, 1e7, 123.456, -0.0
f: .float 0.1, 1e-5
.text
main: la $t0, d
l.d $f12, 0($t0)
li $v0, 3
syscall
li $v0, 11
li $a0, 32
syscall
l.d $f12, 8($t0)
li $v0, 3
syscall
li $v0, 11
syscall
l.d $f12, 16($t0)
li $v0, 3
syscall
li $v0, 11
syscall
l.d $f12, 24($t0)
li $v0, 3
syscall
li $v0, 11
syscall
l.s $f12, f
li $v0, 2
syscall
li $v0, 11
syscall
la $t1, f
l.s $f12, 4($t1)
li $v0, 2
syscall${EXIT}`);
    expect(m.error).toBeNull();
    expect(m.consoleText).toBe('0.1 1.0E7 123.456 -0.0 0.1 1.0E-5');
  });

  it('reads floats and doubles one line at a time (syscalls 6 and 7)', () => {
    const src = `main: li $v0, 6
syscall
mov.s $f12, $f0
li $v0, 2
syscall
li $v0, 7
syscall
mov.d $f12, $f0
li $v0, 3
syscall${EXIT}`;
    const m = runSource(src, { input: ['2.5', ' -1e-3 '] });
    expect(m.consoleText).toBe('2.5-0.001');
    const bad = runSource(src, { input: ['x'] });
    expect(bad.error).toMatchObject({ kind: 'syscall', line: 2, message: 'Invalid float input "x" (syscall 6)' });
    const waiting = runSource(src);
    expect(waiting.status).toBe('awaiting-input');
  });

  it('syscall 5 rejects a decimal and names the service (R2.8)', () => {
    const m = runSource(`li $v0, 5\nsyscall${EXIT}`, { input: ['2.5'] });
    expect(m.error).toMatchObject({ kind: 'syscall', line: 2, message: 'Invalid integer input "2.5" (syscall 5 reads an integer)' });
    expect(runSource(`li $v0, 5\nsyscall\nmove $a0, $v0\nli $v0, 1\nsyscall${EXIT}`, { input: [' -7 '] }).consoleText).toBe('-7');
  });

  it('stops with an alignment error on a misaligned double and names the line', () => {
    const m = runSource(`.data\nx: .word 0, 0, 0\n.text\nmain: la $t0, x\nl.d $f0, 4($t0)${EXIT}`);
    expect(m.error).toMatchObject({ kind: 'alignment', line: 5 });
    expect(m.error!.message).toMatch(/Unaligned doubleword access at address 0x10010004/);
    const s = runSource(`main: li $t0, 2\nlwc1 $f0, 0($t0)${EXIT}`);
    expect(s.error).toMatchObject({ kind: 'alignment', line: 2 });
  });

  it('follows MARS: cvt.w truncates, round.w rounds half to even, NaN and overflow give 0x7fffffff', () => {
    const conv = (op: string, v: number) => {
      const m = runSource(`.data\nf: .float ${v}\n.text\nmain: l.s $f1, f\n${op} $f2, $f1\nmfc1 $t0, $f2${EXIT}`);
      return m.registers.get(8);
    };
    expect([conv('cvt.w.s', 2.7), conv('cvt.w.s', -2.7), conv('round.w.s', 2.5), conv('round.w.s', 3.5), conv('round.w.s', -2.5)]).toEqual([2, -2, 2, 4, -2]);
    expect([conv('ceil.w.s', 1.1), conv('floor.w.s', -1.1), conv('trunc.w.s', -1.9)]).toEqual([2, -2, -1]);
    expect([conv('trunc.w.s', 1e10), conv('cvt.w.s', 1e10), conv('cvt.w.s', -1e10)]).toEqual([0x7fffffff, 0x7fffffff, -0x80000000]);
  });

  it('add.s with an infinite result is an overflow error (as in MARS); sub.s is not', () => {
    const src = (op: string) => `.data\nf: .float 3e38\n.text\nmain: l.s $f1, f\n${op} $f2, $f1, $f1${EXIT}`;
    expect(runSource(src('add.s')).error).toMatchObject({ kind: 'overflow', line: 5 });
    expect(runSource(src('mul.s')).error).toBeNull();
  });

  it('c.lt.s and bc1t branch on the flag, with condition codes', () => {
    const m = runSource(`.data\nf: .float 1, 2\n.text\nmain: la $t0, f\nl.s $f0, 0($t0)\nl.s $f1, 4($t0)\nc.lt.s 2, $f1, $f0\nc.lt.s $f0, $f1
bc1f 2, yes\nli $a0, 0\nj out\nyes: bc1t ok\nli $a0, 1\nj out\nok: li $a0, 2\nout: li $v0, 1\nsyscall${EXIT}`);
    expect(m.consoleText).toBe('2');
    expect(m.fpRegisters.flags).toBe(1);
  });

  it('pipeline: an FP load followed by its use is a load-use ghost on the FP register; bc1t reads the flag in ID', () => {
    const p = assembleOk(`.data\nd: .double 2\n.text\nmain: l.d $f2, d\nadd.d $f4, $f2, $f2\nc.eq.d $f4, $f2\nbc1t main2\nmain2: nop${EXIT}`);
    const m = new Machine(p);
    m.run();
    const r = simulatePipeline(m.trace, { forwarding: true, branchResolution: 'ID' });
    const kinds = r.hazards.map((h) => [h.kind, h.register]);
    expect(kinds).toContainEqual(['load-use', fpReg(2)]);
    expect(kinds).toContainEqual(['branch-data', 66]);
  });
});

describe('the moving-average program (R2.10)', () => {
  const src = readFileSync('tests/fixtures/fp-smooth.s', 'utf8');
  const run = (input: string[]) => {
    const m = new Machine(assembleOk(src), { input });
    m.run();
    return m;
  };
  it('assembles, runs and prints the hand-checked result', () => {
    // n = 5, x = 1, 2, 4, 8, 16, every value exact in binary. y[i] = 0.25 x[i-1] + 0.5 x[i] + 0.25 x[i+1]:
    // y1 = 0.25 + 1 + 1 = 2.25, y2 = 0.5 + 2 + 2 = 4.5, y3 = 1 + 4 + 4 = 9 (Java prints 9.0).
    const m = run(['5', '1', '2', '4', '8', '16']);
    expect(m.status).toBe('exited');
    expect(m.consoleText).toBe('2.25 4.5 9.0 ');
  });
  it('prints the Java text of an inexact double, against a reference summed in IEEE doubles in the same order', () => {
    // One window: ((0 + 0.25 * a) + 0.5 * b) + 0.25 * c. In IEEE double this is 2.3499999999999996, not 2.35.
    const [a, b, c] = [1.1, 2.3, 3.7];
    const want = String(((0 + 0.25 * a) + 0.5 * b) + 0.25 * c);
    expect(want).toBe('2.3499999999999996');
    expect(run(['3', '1.1', '2.3', '3.7']).consoleText).toBe(`${want} `);
  });
  it('prints nothing for fewer than 3 values or more than 8', () => {
    expect(run(['2', '1', '2']).consoleText).toBe('');
    expect(run(['0']).status).toBe('exited');
    expect(run(['9', ...'123456789'.split('')]).consoleText).toBe('');
  });
  it('uses .align 3, .space, l.d, s.d, mul.d, add.d, syscalls 5, 7 and 3, jal, a nested loop and loads followed by their use', () => {
    for (const re of [/\.align 3/, /\.space/, /li\s+\$v0, 5/, /li\s+\$v0, 7/, /li\s+\$v0, 3/, /jal\s+smooth/]) expect(src).toMatch(re);
    const m = run(['5', '1', '2', '4', '8', '16']);
    const ops = new Set(m.trace.map((e) => e.op));
    for (const op of ['ldc1', 'sdc1', 'mul.d', 'add.d', 'jal', 'jr', 'mtc1'] as const) expect(ops.has(op as never), op).toBe(true);
    // Nested loop: 3 windows (i = 1..3), each runs the 3-step inner loop, so mul.d executes 3 * 3 = 9 times.
    expect(m.trace.filter((e) => e.op === 'mul.d')).toHaveLength(9);
    const r = simulatePipeline(m.trace, { forwarding: true, branchResolution: 'ID' });
    const loadUse = r.hazards.filter((h) => h.kind === 'load-use' && h.register !== null && h.register >= 34 && h.register <= 65);
    expect(loadUse.length).toBeGreaterThan(0);
  });
});

describe('Java text: exact decimal ties (mutation testing, v4 R7)', () => {
  it('matches a real JVM on 120 values where the shortest digits end in an exact tie (Java keeps the even digit)', () => {
    // Picked from 200,000 JVM-printed values as the ones where rounding half away from zero (JS toPrecision)
    // gives other digits than Java, so every line exercises the tie path of javaFormat.ts.
    const view = new DataView(new ArrayBuffer(8));
    const lines = readFileSync('tests/fixtures/java-tostring-ties.txt', 'utf8').trim().split('\n');
    expect(lines).toHaveLength(120);
    for (const line of lines) {
      const [db, ds, fb, fs] = line.split(' ');
      view.setBigInt64(0, BigInt(db!));
      expect(javaDoubleToString(view.getFloat64(0)), db).toBe(ds);
      view.setInt32(0, Number(fb));
      expect(javaFloatToString(view.getFloat32(0)), fb).toBe(fs);
    }
  });
});

describe('Java text (V4-9 fixture)', () => {
  it('matches Double.toString and Float.toString on 400 values printed by a real JVM', () => {
    const view = new DataView(new ArrayBuffer(8));
    const lines = readFileSync('tests/fixtures/java-tostring.txt', 'utf8').trim().split('\n');
    expect(lines).toHaveLength(400);
    for (const line of lines) {
      const [db, ds, fb, fs] = line.split(' ');
      view.setBigInt64(0, BigInt(db!));
      expect(javaDoubleToString(view.getFloat64(0)), db).toBe(ds);
      view.setInt32(0, Number(fb));
      expect(javaFloatToString(view.getFloat32(0)), fb).toBe(fs);
    }
  });
});
