---
inclusion: always
---
# MIPS subset and pipeline model (source of truth)

Goal: run, unedited, the small programs a typical intro course assigns (print a string, add from memory, compare, a summation loop,
string reverse, a Fibonacci array, bubble sort, recursive exponentiation, Shell sort).
Three fixtures written from scratch (`fast-power.s`, `shell-sort.s`, `fp-smooth.s`) check this. Together they use `mul`, 3-operand `div`, `blez`, `beqz`/`bnez`, `bgt`/`ble`,
bare-label `lw`/`sw`, `.align 2/3`, `.space`, `l.d`/`mul.d`/syscall 3 and 7, and each ends with syscall 10.
Since v4 the subset also covers the part of coprocessor 1 that courses teach, plus the MARS directives and syscalls students use.

## Assembler
- Sections: `.data` and `.text`. The entry point is `main:`; if it is missing, the first `.text` instruction.
- Directives: `.word`, `.half`, `.byte`, `.float`, `.double`, `.asciiz`, `.ascii`, `.space`, `.align`, `.globl` (accepted, ignored),
  `.eqv NAME tokens` (later occurrences of NAME are replaced textually, as MARS does).
  Alignment follows MARS: `.half` 2, `.word` and `.float` 4, `.double` 8. `.align 0` switches automatic alignment off for the rest of the
  current data segment, until the next `.data`.
- Comments start with `#`. Labels are written `name:`. Registers can be given by name (`$t0`) or number (`$8`).
- Addressing for loads and stores: `offset($reg)`, `label($reg)` or `label`.
- Errors report the line number, the column and a short message. Bad input never crashes the assembler.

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
Input comes from the input box, one line per read, as in MARS. Float and double output is the text that Java's
`Float.toString` / `Double.toString` gives, as MARS prints it.

## Pseudo-instructions (each expands to real instructions; the pipeline sees the expansion)
li, la, move, b, blt, bgt, ble, bge, beqz, bnez, nop, l.s, s.s, l.d, s.d (aliases of lwc1, swc1, ldc1, sdc1, with
the same label forms as `lw`/`sw`), 3-operand `div rd, rs, rt` / `rem rd, rs, rt`, and `div`/`rem`/`mul rd, rs, imm`.
The expansions are those of MARS 4.5 (its PseudoOps.txt), so `$at`, addresses and the pipeline match MARS exactly:
- `b L` is `bgez $zero, L`; `move` is `addu rd, $zero, rs`; `nop` is `sll $zero, $zero, 0`.
- `div rd, rs, rt` is `bne rt, $zero, +1` + `break` + `div rs, rt` + `mflo rd` (`rem`: `mfhi rd`); with delayed branching
  a `nop` follows the `bne`. Dividing by zero therefore stops at the `break`, a runtime error that names the line.
  `div/rem/mul rd, rs, imm` put the immediate in `$at` (`addi $at, $zero, imm`, or `lui`+`ori` for 32 bits) and do no check.
- With an immediate: `blt rs, i` is `slti $at, rs, i` + `bne`; `bge` is the same with `beq`; `bgt rs, i` is
  `addi $at, $zero, i` + `slt $at, $at, rs` + `bne`; `ble rs, i` is `addi $at, rs, -1` + `slti $at, $at, i` + `bne`
  (so `ble` on -2^31 overflows, as in MARS). A 32-bit immediate is `lui`+`ori` into `$at` + `slt $at, rs, $at`, using
  `i + 1` for `bgt` (then `beq`) and for `ble` (then `bne`).
- `la rd, L` and a 32-bit `li` are `lui $at, hi` + `ori rd, $at, lo`; a 16-bit `li` is `addiu` (signed) or `ori` (unsigned).
- Loads and stores: `label` is `lui $at, hi` + `op rt, lo($at)`, and `label($r)` adds `addu $at, $at, $r`. A 16-bit unsigned
  absolute address or offset uses `ori $at, $zero, v` (integer loads and stores only); a 32-bit one uses `lui $at, hi`.
  `hi` gets +1 when the signed low half is negative.

## Semantics to property-test
- `$zero` is 0 after every instruction.
- Immediates are sign-extended for arithmetic, branch and load/store offsets, and zero-extended for andi/ori/xori.
- add/sub/addi raise an overflow error; addu/subu/addiu wrap modulo 2^32.
- lb sign-extends and lbu zero-extends.
- Memory is little-endian (the MARS default), and the UI shows that.
- Branch targets are PC-relative (PC+4 + offset*4). Delayed branches are OFF by default (the MARS default) and are a setting.
  With "Delayed branching" on, the instruction after a branch or jump (the delay slot) runs before the transfer takes
  effect, and `jal` stores PC+8 in `$ra`.
- FP: single-precision results are rounded with `Math.fround`, NaN results are canonical (0x7fc00000, 0x7ff8000000000000),
  and abs/neg/mov are bit operations. As in MARS 4.5: `cvt.w` is a Java (int) cast (toward zero, NaN gives 0, saturating);
  trunc/round/ceil/floor.w give 0x7fffffff for NaN, infinity or an out-of-range value; an infinite `add.s` result is an
  arithmetic overflow error (`add.s` only).

## Pipeline timing model (classic textbook 5-stage, configurable)
- Stages are IF, ID, EX, MEM, WB. With no hazard, one instruction is issued per cycle.
- The register file is written in the first half of WB and read in the second half of ID.
- Forwarding (a toggle) covers EX/MEM -> EX and MEM/WB -> EX.
- Load-use hazard: 1 stall, even with forwarding.
- Without forwarding, a dependent instruction waits until the producer reaches WB (up to 2 stalls).
- Branches (beq/bne and the expanded pseudo-branches) are resolved in ID with a not-taken prediction; a taken branch flushes 1 instruction.
  A branch that depends on the ALU result just before it stalls 1 cycle; if that result is a load, it stalls 2 cycles.
- j/jal/jr are resolved in ID and flush 1 instruction.
- mult/multu/div/divu/mul/mfhi/mflo take one cycle in EX (a simplification; say so in the UI). HI and LO count as
  registers for hazards.
- syscall reads $v0 in EX, as an ALU instruction does, together with $a0 for services 1, 4, 9, 11, 17, with $a0 and $a1 for 8,
  with $f12 for 2 and with $f12/$f13 for 3. So `li $v0, n; syscall` makes no ghost when forwarding is on.
  It writes $v0 for 5, 9, 12 and $f0 (and $f1) for 6 (7).
- FP operations take one cycle in EX (a simplification; say so under Limitations). FP loads follow the load-use rule,
  `c.xx` writes the condition flag, and `bc1t`/`bc1f` read it in ID like a branch. FP registers and the flag count as
  registers for hazards (ids 34..65 and 66).
- With delayed branching on, a taken branch or jump flushes one instruction fewer (0 when decided in ID, 2 in MEM).
- Every stall or flush records a Hazard {kind, producerLine, consumerLine, register, cyclesLost, wouldForwardingFix}.

Invariant: for any program, the final registers and memory are the same with forwarding on, with forwarding off and in
the functional simulator. Only the cycle counts differ.

If the course you follow teaches another convention (for example branches resolved in MEM), add it as a setting.
Do not change the default silently.
