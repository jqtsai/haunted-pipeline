---
inclusion: always
---
# MIPS subset and pipeline model (source of truth)

Goal: run the small programs a typical intro course assigns (print string, add from memory, compare, summation loop,
string reverse, Fibonacci array, bubble sort, recursive factorial, quicksort) without edits.
Checked against real course homework: it uses `mul`, 3-operand `div`, `blez`, `beqz`/`bnez`, `bgt`/`ble`,
bare-label `lw`/`sw`, `.align 2/3`, `.space`, and ends with syscall 10. Floating point (`l.d`, syscall 3/7) stays out of scope.

## Assembler
- Sections: `.data`, `.text`; `main:` is the entry point (fall back to first `.text` instruction).
- Directives: `.word`, `.byte`, `.asciiz`, `.ascii`, `.space`, `.align`, `.globl` (accepted, ignored).
- Comments with `#`. Labels `name:`. Registers by name (`$t0`) and number (`$8`).
- Addressing: `offset($reg)` and `label($reg)` / `label` for loads and stores.
- Errors: report line number, column and a short message; never crash on bad input.

## Real instructions
R-type: add, addu, sub, subu, and, or, xor, nor, slt, sltu, sll, srl, sra, jr, mult, multu, div, divu, mfhi, mflo
MIPS32: mul rd, rs, rt (rd = low 32 bits of the signed product; like MARS it also sets HI and LO)
I-type: addi, addiu, andi, ori, xori, slti, sltiu, lui, lw, sw, lb, lbu, sb, beq, bne, blez, bgtz, bltz, bgez
J-type: j, jal
`syscall` with $v0 = 1 (print int), 4 (print string), 5 (read int, from an input box), 10 (exit), 11 (print char).

## Pseudo-instructions (expand to real instructions; the pipeline sees the expansion)
li, la, move, b, blt, bgt, ble, bge, beqz, bnez, nop, and 3-operand `div rd, rs, rt` / `rem rd, rs, rt`
(expand to `div rs, rt` + `mflo rd` / `mfhi rd`; divide by zero is a runtime error naming the line).
`blt/bgt/ble/bge` also accept an immediate second operand (load it into `$at` first, as MARS does).
Use `$at` for temporaries exactly as MARS does: `la rd, L` and 32-bit `li` are `lui $at, hi` + `ori rd, $at, lo`.
For `lw/sw rt, label`, `hi` must be adjusted (+1) when the signed low half is negative.

## Semantics to property-test
- `$zero` is always 0 after any instruction.
- Immediates: sign-extended for arithmetic/branch/load-store offsets; zero-extended for andi/ori/xori.
- add/sub/addi raise an overflow error; addu/subu/addiu wrap modulo 2^32.
- lb sign-extends, lbu zero-extends.
- Byte order: little-endian (MARS default); show it in the UI.
- Branch targets are PC-relative (PC+4 + offset*4); delayed branches are OFF (MARS default).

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
- syscall: reads $v0 (and $a0 for services 1, 4, 11) in EX, like an ALU instruction, so `li $v0, n; syscall`
  does not create a ghost when forwarding is on.
- Every stall/flush records a Hazard {kind, producerLine, consumerLine, register, cyclesLost, wouldForwardingFix}.

Invariant: for any program, final registers and memory are identical with forwarding on and off,
and identical to the functional simulator. Only cycle counts differ.

If the course you follow teaches a different convention (e.g. branch resolved in MEM), make it a setting,
do not silently change the default.
