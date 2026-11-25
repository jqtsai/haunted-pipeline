// Coprocessor 1 register file (v4).
//
// mips-subset.md, "Real instructions", Coprocessor 1: FP registers $f0..$f31 (32 bits; a double is an
// even/odd pair, even = low word) and the condition flags (MARS has 8; c.xx and bc1t/bc1f take an
// optional condition code 0..7). Values are raw 32-bit patterns; fpu.ts interprets them.
export class FpRegisters {
  private readonly r = new Int32Array(32);
  /** Bit i is condition flag i. */
  flags = 0;
  get(n: number): number {
    return this.r[n] ?? 0;
  }
  set(n: number, bits: number): void {
    if (n >= 0 && n < 32) this.r[n] = bits;
  }
  /** Low word in `n` (even), high word in `n + 1`. */
  getPair(n: number): { lo: number; hi: number } {
    return { lo: this.get(n), hi: this.get(n + 1) };
  }
  setPair(n: number, lo: number, hi: number): void {
    this.set(n, lo);
    this.set(n + 1, hi);
  }
  flag(cc: number): boolean {
    return ((this.flags >>> cc) & 1) === 1;
  }
  setFlag(cc: number, on: boolean): void {
    this.flags = on ? this.flags | (1 << cc) : this.flags & ~(1 << cc);
  }
  values(): number[] {
    return Array.from(this.r);
  }
  clone(): FpRegisters {
    const c = new FpRegisters();
    c.r.set(this.r);
    c.flags = this.flags;
    return c;
  }
}
