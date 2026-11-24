// Dynamic instruction stream produced by the functional simulator and consumed by the
// pipeline model.
//
// structure.md: the pipeline model consumes the functional simulator's dynamic instruction
// stream; it must not re-implement ALU semantics. A TraceEntry therefore carries only which
// registers are read and written, never their values.
// mips-subset.md, "Pipeline timing model": HI and LO are tracked as registers for hazards
// (ids 32 and 33). Only beq/bne/blez/bgtz/bltz/bgez and jr read in ID; everything else,
// including syscall, reads in EX.

import type { Instr, Op, Reg } from '../isa';

export type Kind = 'alu' | 'load' | 'store' | 'branch' | 'jump' | 'jr' | 'syscall';

export interface TraceEntry {
  /** 0-based index in the dynamic stream. */
  seq: number;
  pc: number;
  line: number;
  op: Op;
  instr: Instr;
  kind: Kind;
  /** Registers read, in tie-break order (rs before rt, $v0 before $a0). $zero excluded. */
  reads: Reg[];
  readStage: 'EX' | 'ID';
  /** Registers written. $zero excluded. mult/div/mul include HI and LO. */
  writes: Reg[];
  /** Branches: condition held. j/jal/jr: always true. Others: false. */
  taken: boolean;
}

const ID_READERS: ReadonlySet<Op> = new Set<Op>(['beq', 'bne', 'blez', 'bgtz', 'bltz', 'bgez', 'jr']);

export function readStageOf(op: Op): 'EX' | 'ID' {
  return ID_READERS.has(op) ? 'ID' : 'EX';
}

export function kindOf(op: Op): Kind {
  switch (op) {
    case 'lw': case 'lb': case 'lbu': return 'load';
    case 'sw': case 'sb': return 'store';
    case 'beq': case 'bne': case 'blez': case 'bgtz': case 'bltz': case 'bgez': return 'branch';
    case 'j': case 'jal': return 'jump';
    case 'jr': return 'jr';
    case 'syscall': return 'syscall';
    default: return 'alu';
  }
}
