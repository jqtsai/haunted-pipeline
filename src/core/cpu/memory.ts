// Sparse byte-addressable memory.
//
// mips-subset.md, "Semantics": Byte order: little-endian (MARS default).
// R4.9: lw/sw on an address that is not a multiple of 4 is an alignment error.
//
// Storage is a map from word-aligned address to the word's unsigned value. Unwritten
// memory reads as 0. A store touches one map entry, so memory use is bounded by the number
// of stores executed (at most the step limit), whatever addresses a program uses.

import { Fault } from './errors';
import { coded } from '../messages';

const hex = (a: number): string => `0x${(a >>> 0).toString(16).padStart(8, '0')}`;

export class Memory {
  private readonly words = new Map<number, number>();

  private static wordAddr(addr: number): number {
    return ((addr >>> 0) & ~3) >>> 0;
  }

  /** Signed 32-bit word, little-endian. */
  readWord(addr: number): number {
    const a = addr >>> 0;
    if (a % 4 !== 0) throw new Fault('alignment', coded('rt.alignWord', { addr: hex(a) }));
    return (this.words.get(a) ?? 0) | 0;
  }

  writeWord(addr: number, value: number): void {
    const a = addr >>> 0;
    if (a % 4 !== 0) throw new Fault('alignment', coded('rt.alignWord', { addr: hex(a) }));
    this.store(a, value >>> 0);
  }

  /** Unsigned byte 0..255. Byte k of a word is bits 8k..8k+7 (little-endian). */
  readByte(addr: number): number {
    const a = addr >>> 0;
    const w = this.words.get(Memory.wordAddr(a)) ?? 0;
    return (w >>> ((a & 3) * 8)) & 0xff;
  }

  writeByte(addr: number, value: number): void {
    const a = addr >>> 0;
    const wa = Memory.wordAddr(a);
    const shift = (a & 3) * 8;
    const w = this.words.get(wa) ?? 0;
    const next = ((w & ~(0xff << shift)) | ((value & 0xff) << shift)) >>> 0;
    this.store(wa, next);
  }

  /** Copies a byte image to consecutive addresses starting at `base`. */
  loadBytes(base: number, bytes: Uint8Array): void {
    bytes.forEach((b, i) => {
      if (b !== 0) this.writeByte(base + i, b);
    });
  }

  /** Independent copy; proportional to the number of non-zero words (design.md section 2). */
  clone(): Memory {
    const c = new Memory();
    for (const [a, w] of this.words) c.words.set(a, w);
    return c;
  }
  /** Number of non-zero words, used to size checkpoints. */
  get wordCount(): number {
    return this.words.size;
  }
  /** Non-zero words in address order: a canonical form for comparing memories. */
  entries(): [number, number][] {
    return [...this.words.entries()].sort((x, y) => x[0] - y[0]);
  }

  private store(wordAddr: number, value: number): void {
    if (value === 0) this.words.delete(wordAddr);
    else this.words.set(wordAddr, value);
  }
}
