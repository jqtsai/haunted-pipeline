// Register file: 32 general registers, HI, LO and the PC.
//
// mips-subset.md, "Semantics": `$zero` is always 0 after any instruction.
// mips-subset.md, "Real instructions": mult/div/mul set HI and LO; HI and LO are tracked as
//   registers (ids 32 and 33, see isa.ts).
//
// Writes to register 0 are ignored, so the $zero invariant holds by construction.
// Values are stored as signed 32-bit integers (Int32Array wraps on assignment).

import { HI, LO, SP, type Reg } from '../isa';

/** MARS defaults (design.md §12, decision 1). */
export const INITIAL_SP = 0x7fffeffc;
export const INITIAL_GP = 0x10008000;
const GP: Reg = 28;

/** 32 general registers + HI + LO. */
export const REGISTER_COUNT = 34;

export class Registers {
  private readonly r = new Int32Array(REGISTER_COUNT);
  pc = 0;

  /** Signed 32-bit value of a general register, HI (32) or LO (33). */
  get(n: Reg): number {
    return this.r[n] ?? 0;
  }

  set(n: Reg, value: number): void {
    if (n === 0 || n < 0 || n >= REGISTER_COUNT) return;
    this.r[n] = value;
  }

  get hi(): number {
    return this.r[HI]!;
  }

  get lo(): number {
    return this.r[LO]!;
  }

  /** All 34 values (signed), indexed by register id. */
  values(): number[] {
    return Array.from(this.r);
  }

  /** Independent copy (time travel checkpoints, design.md section 2). */
  clone(): Registers {
    const c = new Registers();
    c.r.set(this.r);
    c.pc = this.pc;
    return c;
  }
  static initial(entry: number): Registers {
    const regs = new Registers();
    regs.set(SP, INITIAL_SP);
    regs.set(GP, INITIAL_GP);
    regs.pc = entry;
    return regs;
  }
}
