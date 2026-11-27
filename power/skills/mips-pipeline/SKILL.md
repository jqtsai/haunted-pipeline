---
name: mips-pipeline
description: Assemble, run and explain MIPS assembly programs on a 5-stage pipeline (IF, ID, EX, MEM, WB) with the haunted-pipeline MCP tools. Use when the user asks whether a MIPS program assembles, what it prints, how many cycles it takes, or why the pipeline stalls or flushes (load-use, data, branch and control hazards, forwarding).
license: MIT
---

# MIPS programs and pipeline hazards

The haunted-pipeline MCP server runs the same engine as the Haunted Pipeline web app: the MARS 4.5 instruction
subset, pseudo-instructions expanded exactly as MARS expands them, and a classic 5-stage pipeline.

## Which tool

- `assemble`: the user only wants to know whether the program is valid, or wants its labels, instruction count or
  data size. Errors come back with line, column and a message. Use it first when a program is new or was just edited.
- `run_program`: the user wants the console output, the outcome (`exited`, `error`, `limit`, `input`, `assembly-error`), or cycle counts.
  `totals` has `cycles`, `forwardingOn`, `forwardingOff`, `stallCycles` and `flushCycles`.
- `explain_hazards`: the user asks why the program is slow, where it stalls, what a ghost or hazard means, or whether
  forwarding or reordering would help. Quote the `sentence` of each ghost group; do not write your own explanation
  of the timing.

## How to call them

- Every tool takes the program text as `source`, not a file path. Read the file first and pass its full contents.
- If the program reads input (syscall 5, 6 or 7), pass `input` as `"2 3 0.5"` or `[2, 3, 0.5]`, one value per read.
  Without it the outcome is `input` and `runtimeError` says which syscall wanted it.
- Defaults match MARS and the textbook: `forwarding` true, `branch` "ID", `delayedBranching` false,
  `predictor` "none" (predict not taken). Change one setting at a time and say which one you changed.
- To show what forwarding fixes, run once with `forwarding: true` and once with `forwarding: false` and compare
  `totals.cycles`. `totals.forwardingOn` and `totals.forwardingOff` already give both numbers from one run.
- `lang` (en, zh-TW, zh-CN, ja, ko, es, vi) changes the language of sentences and error messages.

## Reading the result

- Each ghost group has a `badge` (RAW, LOAD, BRANCH, FLUSH, MISPREDICT), `producerLine`, `consumerLine`, `register`, `count`
  (how many times it happened), `cyclesLost` per occurrence and `wouldForwardingFix`.
- Line numbers are lines of the source you passed. A pseudo-instruction such as `ble` or `la` expands to several real
  instructions on one line, so producer and consumer can be the same line (the `$at` register).
- Multiply, divide and floating-point operations take one cycle in EX here. That is a simplification of the model,
  so say so if the user asks about their latency.
