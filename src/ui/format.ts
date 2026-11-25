// Text formatting for the UI: numbers and disassembly of real instructions.
// mips-subset.md, "Semantics": branch targets are PC + 4 + offset * 4 (shown as the label).

import { OPS, registerName, type Instr } from '../core/isa';
const f = (n: number | undefined): string => `$f${n ?? 0}`;
const ccText = (i: Instr): string => (i.cc !== undefined && i.cc !== 0 ? `${i.cc}, ` : '');

export const hex32 = (v: number): string => `0x${(v >>> 0).toString(16).padStart(8, '0')}`;
export const hex8 = (v: number): string => (v & 0xff).toString(16).padStart(2, '0');

/** Reverse label map: address -> first label at that address. */
export function labelsByAddress(labels: ReadonlyMap<string, number>): Map<number, string> {
  const out = new Map<number, string>();
  for (const [name, addr] of labels) if (!out.has(addr)) out.set(addr, name);
  return out;
}

/** Real-instruction text, e.g. "lui $at, 0x1001" or "beq $at, $zero, loop". */
export function disassemble(instr: Instr, labelAt: ReadonlyMap<number, string> = new Map()): string {
  const { op } = instr;
  const r = (n: number | undefined) => registerName(n ?? 0);
  const imm = instr.imm ?? 0;
  const target = (addr: number) => labelAt.get(addr >>> 0) ?? hex32(addr);
  const info = OPS[op];
  const immText = info.imm === 'unsigned16' ? `0x${imm.toString(16)}` : String(imm);
  switch (info.shape) {
    case 'rd,rs,rt': return `${op} ${r(instr.rd)}, ${r(instr.rs)}, ${r(instr.rt)}`;
    case 'rd,rt,sa': return `${op} ${r(instr.rd)}, ${r(instr.rt)}, ${instr.shamt ?? 0}`;
    case 'rs': return `${op} ${r(instr.rs)}`;
    case 'rs,rt': return `${op} ${r(instr.rs)}, ${r(instr.rt)}`;
    case 'rd': return `${op} ${r(instr.rd)}`;
    case 'rt,rs,imm': return `${op} ${r(instr.rt)}, ${r(instr.rs)}, ${immText}`;
    case 'rt,imm': return `${op} ${r(instr.rt)}, ${immText}`;
    case 'rt,mem': return `${op} ${r(instr.rt)}, ${imm}(${r(instr.rs)})`;
    case 'rs,rt,label': return `${op} ${r(instr.rs)}, ${r(instr.rt)}, ${target(instr.pc + 4 + imm * 4)}`;
    case 'rs,label': return `${op} ${r(instr.rs)}, ${target(instr.pc + 4 + imm * 4)}`;
    case 'label': return `${op} ${target(instr.target ?? 0)}`;
    case 'none': return op;
    case 'ft,mem': return `${op} ${f(instr.ft)}, ${imm}(${r(instr.rs)})`;
    case 'fd,fs,ft': return `${op} ${f(instr.fd)}, ${f(instr.fs)}, ${f(instr.ft)}`;
    case 'fd,fs': return `${op} ${f(instr.fd)}, ${f(instr.fs)}`;
    case 'rt,fs': return `${op} ${r(instr.rt)}, ${f(instr.fs)}`;
    case 'cc,fs,ft': return `${op} ${ccText(instr)}${f(instr.fs)}, ${f(instr.ft)}`;
    case 'cc,label': return `${op} ${ccText(instr)}${target(instr.pc + 4 + imm * 4)}`;
  }
}

/** The mnemonic of the pseudo-instruction an expanded instruction came from, e.g. "ble". */
export function pseudoMnemonic(instr: Instr): string | null {
  if (instr.fromPseudo === undefined) return null;
  return instr.fromPseudo.split(/\s+/)[0]!.toLowerCase();
}
