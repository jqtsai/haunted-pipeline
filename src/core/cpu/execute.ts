// Executes one real instruction and describes it as a TraceEntry.
//
// mips-subset.md, "Real instructions": every op listed there (see isa.ts).
// mips-subset.md, "Semantics to property-test":
//   - $zero is always 0 (Registers ignores writes to 0).
//   - Immediates: sign-extended for arithmetic/branch/load-store offsets; zero-extended for
//     andi/ori/xori. The assembler stores imm already extended per op (isa.ts, Instr.imm).
//   - add/sub/addi raise an overflow error; addu/subu/addiu wrap modulo 2^32.
//   - lb sign-extends, lbu zero-extends. Little-endian (memory.ts).
//   - Branch targets are PC-relative (PC+4 + offset*4); delayed branches are OFF by default and are a
//     setting. With "Delayed branching" on, `jal` stores PC+8 in $ra (the machine runs the delay slot).
//
// A failing instruction throws a Fault before it changes any register, HI, LO or memory (R4.3).

import { HI, LO, RA, V0, type Instr, type Reg } from '../isa';
import * as alu from './alu';
import { Fault } from './errors';
import { kindOf, readStageOf, type MemAccess, type TraceEntry } from './trace';
import { checkService, runSyscall, syscallReads, syscallWrites, type SyscallContext } from './syscalls';
import { executeFp } from './fpExecute';
import { fpAccess } from '../fpAccess';
import { OPS } from '../isa';
import { coded } from '../messages';

export type CpuState = SyscallContext;

export type ExecResult =
  | { kind: 'done'; entry: TraceEntry; nextPc: number; exit: boolean; stored: { addr: number; size: number } | null }
  | { kind: 'await-input' };

/** Registers in order, without $zero and without duplicates. */
function regList(...rs: (Reg | undefined)[]): Reg[] {
  const out: Reg[] = [];
  for (const r of rs) if (r !== undefined && r !== 0 && !out.includes(r)) out.push(r);
  return out;
}

export function execute(instr: Instr, s: CpuState, seq: number, opts: { delayed?: boolean } = {}): ExecResult {
  const regs = s.regs;
  const g = (r: Reg | undefined): number => (r === undefined ? 0 : regs.get(r));
  const { op, rd, rs, rt, pc } = instr;
  const imm = instr.imm ?? 0;

  let reads: Reg[] = [];
  let writes: Reg[] = [];
  let nextPc = (pc + 4) >>> 0;
  let taken = false;
  let exit = false;
  let stored: { addr: number; size: number } | null = null;

  const rType = (f: (a: number, b: number) => number): void => {
    const v = f(g(rs), g(rt));
    reads = regList(rs, rt);
    writes = regList(rd);
    regs.set(rd!, v);
  };
  const iType = (f: (a: number, b: number) => number): void => {
    const v = f(g(rs), imm);
    reads = regList(rs);
    writes = regList(rt);
    regs.set(rt!, v);
  };
  const shift = (f: (v: number, s: number) => number): void => {
    const v = f(g(rt), instr.shamt ?? 0);
    reads = regList(rt);
    writes = regList(rd);
    regs.set(rd!, v);
  };
  const hiLo = (f: (a: number, b: number) => alu.HiLo): alu.HiLo => {
    const r = f(g(rs), g(rt));
    reads = regList(rs, rt);
    writes = [HI, LO];
    regs.set(HI, r.hi);
    regs.set(LO, r.lo);
    return r;
  };
  const branch = (cond: boolean, rtUsed: boolean): void => {
    reads = rtUsed ? regList(rs, rt) : regList(rs);
    taken = cond;
    if (cond) nextPc = (pc + 4 + imm * 4) >>> 0;
  };
  const address = (): number => (g(rs) + imm) >>> 0;
  // v4: the effective address is taken before execution (a load may overwrite its own base register).
  const kind = kindOf(op);
  const mem: MemAccess[] = [];
  if (kind === 'load' || kind === 'store') {
    const a = address();
    const write = kind === 'store';
    if (op === 'ldc1' || op === 'sdc1') mem.push({ addr: a, size: 4, write }, { addr: (a + 4) >>> 0, size: 4, write });
    else mem.push({ addr: a, size: op === 'lb' || op === 'lbu' || op === 'sb' ? 1 : 4, write });
  }
  // v4: coprocessor 1 (fpExecute.ts). Access lists are static; bc1t/bc1f branch like beq.
  const shape = OPS[op].shape;
  const isFp = op.includes('.') || shape === 'ft,mem' || shape === 'rt,fs' || shape === 'cc,label';
  if (isFp) {
    const out = executeFp(instr, s);
    ({ reads, writes } = fpAccess(instr));
    stored = out.stored;
    taken = out.taken;
    if (taken) nextPc = (pc + 4 + imm * 4) >>> 0;
  } else switch (op) {
    case 'add': rType((a, b) => alu.addChecked(a, b, 'add')); break;
    case 'addu': rType(alu.addWrap); break;
    case 'sub': rType((a, b) => alu.subChecked(a, b, 'sub')); break;
    case 'subu': rType(alu.subWrap); break;
    case 'and': rType(alu.and); break;
    case 'or': rType(alu.or); break;
    case 'xor': rType(alu.xor); break;
    case 'nor': rType(alu.nor); break;
    case 'slt': rType(alu.slt); break;
    case 'sltu': rType(alu.sltu); break;
    case 'sll': shift(alu.sll); break;
    case 'srl': shift(alu.srl); break;
    case 'sra': shift(alu.sra); break;

    case 'mult': hiLo(alu.mult); break;
    case 'multu': hiLo(alu.multu); break;
    // mips-subset.md: real div/divu by zero raise no exception and leave HI and LO unchanged (MARS).
    case 'div':
    case 'divu':
      if (g(rt) === 0) {
        reads = regList(rs, rt);
        writes = [HI, LO];
      } else hiLo(op === 'div' ? alu.div : alu.divu);
      break;
    case 'break':
      // MARS's div/rem expansion branches over this break unless the divisor is zero.
      if (instr.fromPseudo !== undefined && /^(div|rem)\b/i.test(instr.fromPseudo)) {
        throw new Fault('divzero', coded('rt.divzeroIn', { pseudo: String(instr.fromPseudo) }));
      }
      throw new Fault('break', coded('rt.break'));
    case 'mul': {
      const r = hiLo(alu.mult);
      writes = regList(rd, HI, LO);
      regs.set(rd!, r.lo);
      break;
    }
    case 'mfhi':
      reads = [HI];
      writes = regList(rd);
      regs.set(rd!, regs.hi);
      break;
    case 'mflo':
      reads = [LO];
      writes = regList(rd);
      regs.set(rd!, regs.lo);
      break;

    case 'addi': iType((a, b) => alu.addChecked(a, b, 'addi')); break;
    case 'addiu': iType(alu.addWrap); break;
    case 'andi': iType(alu.and); break;
    case 'ori': iType(alu.or); break;
    case 'xori': iType(alu.xor); break;
    case 'slti': iType(alu.slt); break;
    case 'sltiu': iType(alu.sltu); break;
    case 'lui':
      writes = regList(rt);
      regs.set(rt!, imm << 16);
      break;

    case 'lw': {
      const v = s.mem.readWord(address());
      reads = regList(rs);
      writes = regList(rt);
      regs.set(rt!, v);
      break;
    }
    case 'lb':
    case 'lbu': {
      const b = s.mem.readByte(address());
      reads = regList(rs);
      writes = regList(rt);
      regs.set(rt!, op === 'lb' ? (b << 24) >> 24 : b);
      break;
    }
    case 'sw': {
      const a = address();
      s.mem.writeWord(a, g(rt));
      reads = regList(rs, rt);
      stored = { addr: a, size: 4 };
      break;
    }
    case 'sb': {
      const a = address();
      s.mem.writeByte(a, g(rt));
      reads = regList(rs, rt);
      stored = { addr: a, size: 1 };
      break;
    }

    case 'beq': branch(g(rs) === g(rt), true); break;
    case 'bne': branch(g(rs) !== g(rt), true); break;
    case 'blez': branch(g(rs) <= 0, false); break;
    case 'bgtz': branch(g(rs) > 0, false); break;
    case 'bltz': branch(g(rs) < 0, false); break;
    case 'bgez': branch(g(rs) >= 0, false); break;

    case 'j':
      taken = true;
      nextPc = instr.target! >>> 0;
      break;
    case 'jal':
      taken = true;
      writes = [RA];
      regs.set(RA, pc + (opts.delayed === true ? 8 : 4));
      nextPc = instr.target! >>> 0;
      break;
    case 'jr':
      reads = regList(rs);
      taken = true;
      nextPc = g(rs) >>> 0;
      break;

    case 'syscall': {
      const service = regs.get(V0);
      checkService(service);
      const res = runSyscall(s);
      if (res.outcome === 'await-input') return { kind: 'await-input' };
      reads = syscallReads(service);
      writes = syscallWrites(service);
      exit = res.outcome === 'exit';
      stored = res.stored;
      break;
    }
  }

  const entry: TraceEntry = {
    seq, pc, line: instr.line, op, instr,
    kind, reads, readStage: readStageOf(op), writes, taken, mem,
  };
  return { kind: 'done', entry, nextPc, exit, stored };
}
