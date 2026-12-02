---
inclusion: always
---
# MIPS subset and pipeline model (source of truth)

Goal: run the small programs a typical intro course assigns (print string, add from memory, compare, summation loop,
string reverse, Fibonacci array, bubble sort, recursive exponentiation, Shell sort) without edits.
Checked against three from-scratch fixtures (`fast-power.s`, `shell-sort.s`, `fp-smooth.s`) that use `mul`, 3-operand `div`, `blez`, `beqz`/`bnez`, `bgt`/`ble`,
bare-label `lw`/`sw`, `.align 2/3`, `.space`, `l.d`/`mul.d`/syscall 3 and 7, and end with syscall 10.
Since v4 the subset also covers the course part of coprocessor 1 and the MARS directives and syscalls students use.

## Assembler
- Sections: `.data`, `.text`; `main:` is the entry point (fall back to first `.text` instruction).
- Directives: `.word`, `.half`, `.byte`, `.float`, `.double`, `.asciiz`, `.ascii`, `.space`, `.align`, `.globl` (accepted, ignored),
  `.eqv NAME tokens` (textual substitution of later occurrences of NAME, as MARS does).
  Alignment as in MARS: `.half` 2, `.word` and `.float` 4, `.double` 8; `.align 0` turns it off for the rest of the
  current data segment (until the next `.data`).
- Comments with `#`. Labels `name:`. Registers by name (`$t0`) and number (`$8`).
- Addressing: `offset($reg)` and `label($reg)` / `label` for loads and stores.
- Errors: report line number, column and a short message; never crash on bad input.

## Real instructions
R-type: add, addu, sub, subu, and, or, xor, nor, slt, sltu, sll, srl, sra, jr, mult, multu, div, divu, mfhi, mflo
MIPS32: mul rd, rs, rt (rd = low 32 bits of the signed product; like MARS it also sets HI and LO)
I-type: addi, addiu, andi, ori, xori, slti, sltiu, lui, lw, sw, lb, lbu, sb, beq, bne, blez, bgtz, bltz, bgez
J-type: j, jal
`break` (stops with a runtime error; MARS uses it in the `div`/`rem` expansion). Real `div`/`divu` by zero raise no
exception and leave HI and LO unchanged, as in MARS ("no arithmetic exception under any circumstances").
Coprocessor 1 (v4, floating point): FP registers `$f0`..`$f31` (32 bits; a double is an even/odd pair, even = low word)
and one condition flag (MARS has 8; `c.xx` and `bc1t/bc1f` accept an optional condition code 0..7).
  lwc1, swc1, ldc1, sdc1 (ldc1/sdc1 need an 8-byte aligned address), mtc1, mfc1, bc1t, bc1f
  add.s/.d, sub.s/.d, mul.s/.d, div.s/.d, sqrt.s/.d, abs.s/.d, neg.s/.d, mov.s/.d
  cvt.s.d, cvt.s.w, cvt.d.s, cvt.d.w, cvt.w.s, cvt.w.d, trunc.w, round.w (half to even), ceil.w, floor.w (.s/.d)
  c.eq, c.lt, c.le (.s/.d); a NaN operand makes the comparison false.
  Double operations need even register numbers (an odd one is an assembly error).
`syscall` with $v0 = 1 (print int), 2 (print float, $f12), 3 (print double, $f12/$f13), 4 (print string), 5 (read int),
6 (read float, to $f0), 7 (read double, to $f0/$f1), 8 (read string: $a0 buffer, $a1 length), 9 (sbrk: $a0 bytes, heap from
0x10040000, word aligned), 10 (exit), 11 (print char), 12 (read char), 17 (exit with the value of $a0).
Reads come from the input box one line at a time, as in MARS. Float and double text is the text of Java's
`Float.toString` / `Double.toString`, as MARS prints it.

## Pseudo-instructions (expand to real instructions; the pipeline sees the expansion)
li, la, move, b, blt, bgt, ble, bge, beqz, bnez, nop, l.s, s.s, l.d, s.d (aliases of lwc1, swc1, ldc1, sdc1, with
the same label forms as `lw`/`sw`), 3-operand `div rd, rs, rt` / `rem rd, rs, rt`, and `div`/`rem`/`mul rd, rs, imm`.
Expansions are MARS 4.5's (its PseudoOps.txt), so `$at`, addresses and the pipeline match MARS exactly:
- `b L` is `bgez $zero, L`; `move` is `addu rd, $zero, rs`; `nop` is `sll $zero, $zero, 0`.
- `div rd, rs, rt` is `bne rt, $zero, +1` + `break` + `div rs, rt` + `mflo rd` (`rem`: `mfhi rd`); with delayed branching
  a `nop` follows the `bne`. Divide by zero therefore stops at the `break`, a runtime error naming the line.
  `div/rem/mul rd, rs, imm` load the immediate into `$at` (`addi $at, $zero, imm`, or `lui`+`ori` for 32 bits), no check.
- With an immediate: `blt rs, i` is `slti $at, rs, i` + `bne`; `bge` the same with `beq`; `bgt rs, i` is
  `addi $at, $zero, i` + `slt $at, $at, rs` + `bne`; `ble rs, i` is `addi $at, rs, -1` + `slti $at, $at, i` + `bne`
  (so `ble` on -2^31 overflows, as in MARS). A 32-bit immediate is `lui`+`ori` into `$at` + `slt $at, rs, $at`, with
  `i + 1` for `bgt` (then `beq`) and `ble` (then `bne`).
- `la rd, L` and 32-bit `li` are `lui $at, hi` + `ori rd, $at, lo`; 16-bit `li` is `addiu` (signed) or `ori` (unsigned).
- Loads and stores: `label` is `lui $at, hi` + `op rt, lo($at)`, `label($r)` adds `addu $at, $at, $r`; a 16-bit unsigned
  absolute address or offset uses `ori $at, $zero, v` (integer loads and stores only), a 32-bit one `lui $at, hi`.
  `hi` is adjusted (+1) when the signed low half is negative.

## Semantics to property-test
- `$zero` is always 0 after any instruction.
- Immediates: sign-extended for arithmetic/branch/load-store offsets; zero-extended for andi/ori/xori.
- add/sub/addi raise an overflow error; addu/subu/addiu wrap modulo 2^32.
- lb sign-extends, lbu zero-extends.
- Byte order: little-endian (MARS default); show it in the UI.
- Branch targets are PC-relative (PC+4 + offset*4); delayed branches are OFF by default (MARS default) and are a setting.
  With "Delayed branching" on, the instruction after a branch or jump (the delay slot) runs before the transfer takes
  effect, and `jal` stores PC+8 in `$ra`.
- FP: single results are rounded with `Math.fround`, NaN results are canonical (0x7fc00000, 0x7ff8000000000000);
  abs/neg/mov are bit operations. As in MARS 4.5: `cvt.w` is a Java (int) cast (toward zero, NaN gives 0, saturates);
  trunc/round/ceil/floor.w give 0x7fffffff for NaN, infinity or out of range; an infinite `add.s` result is an
  arithmetic overflow error (only add.s).

## Pipeline timing model (classic textbook 5-stage, configurable)
- Stages IF, ID, EX, MEM, WB; one instruction issued per cycle when no hazard.
- Register file writes in the first half of WB and reads in the second half of ID.
- Forwarding (toggle): EX/MEM -> EX and MEM/WB -> EX.
- Load-use hazard: 1 stall even with forwarding.
- Without forwarding: a dependent instruction waits until the producer reaches WB (up to 2 stalls).
- Branches (beq/bne and expanded pseudo-branches): resolved in ID, predict not-taken, 1 flushed instruction if taken.
  A branch that depends on the immediately preceding ALU result stalls 1 cycle; on a preceding load, 2 cycles.
- j/jal/jr: resolved in ID, 1 flushed instruction.
- mult/multu/div/divu/mul/mfhi/mflo: single-cycle in EX (a simplification; say so in the UI). HI and LO are tracked
  as registers for hazards.
- syscall: reads $v0 (and $a0 for services 1, 4, 9, 11, 17; $a0 and $a1 for 8; $f12 for 2; $f12/$f13 for 3) in EX,
  like an ALU instruction, so `li $v0, n; syscall` does not create a ghost when forwarding is on. It writes $v0 for
  5, 9, 12 and $f0 (and $f1) for 6 (7).
- FP operations are single-cycle in EX (a simplification; say so under Limitations). FP loads follow the load-use rule,
  `c.xx` writes the condition flag, `bc1t`/`bc1f` read it in ID like a branch. FP registers and the flag are tracked as
  registers for hazards (ids 34..65 and 66).
- With delayed branching on, a taken branch or jump flushes one instruction fewer (0 when decided in ID, 2 in MEM).
- Every stall/flush records a Hazard {kind, producerLine, consumerLine, register, cyclesLost, wouldForwardingFix}.

Invariant: for any program, final registers and memory are identical with forwarding on and off,
and identical to the functional simulator. Only cycle counts differ.

If the course you follow teaches a different convention (e.g. branch resolved in MEM), make it a setting,
do not silently change the default.
