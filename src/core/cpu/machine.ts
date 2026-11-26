// The functional (single-cycle) simulator: step, run, reset, input, snapshot.
//
// structure.md: src/core/cpu is the functional simulator: registers, memory, syscalls.
// tech.md: deterministic; the same program and settings always produce the same trace.
// R5.5 / design.md §12 decision 2: stop after 100,000 instructions with "step limit reached".
// R5.9 / design.md §5: run(budget) only decides where to pause, so chunked runs give the same
//   result as one uninterrupted run.
//
// Reset keeps every input value provided so far and rewinds to the first one, so Reset + Run
// replays the same run without retyping (and keeps run, reset, run identical, P12).

import type { Program } from '../assembler';
import { REGISTER_COUNT, Registers } from './registers';
import { Memory } from './memory';
import { FpRegisters } from './fpregs';
import { HEAP_BASE } from './syscalls';
import { kindOf } from './trace';
import { execute, type CpuState } from './execute';
import { Fault, type RuntimeError } from './errors';
import type { TraceEntry } from './trace';
import type { Reg } from '../isa';
import { coded, type Coded } from '../messages';
const fields = (m: Coded): { message: string; code: Coded['code']; args: Coded['args'] } => ({ message: m.message, code: m.code, args: m.args });

export const DEFAULT_STEP_LIMIT = 100_000;

export type Status = 'ready' | 'running' | 'awaiting-input' | 'exited' | 'error' | 'limit';

export interface StepOutcome {
  status: Status;
  /** Instructions executed by this call. */
  executed: number;
  error: RuntimeError | null;
}

/** A copy of everything a replay needs (design.md section 2). Taken with Machine.checkpoint(). */
export interface Checkpoint {
  readonly steps: number;
  readonly regs: Registers;
  readonly fp: FpRegisters;
  readonly mem: Memory;
  readonly console: readonly string[];
  readonly inputNext: number;
  readonly heap: number;
  readonly exitCode: number | null;
  readonly delayTarget: number | null;
  readonly status: Status;
  readonly error: RuntimeError | null;
  readonly lastLine: number | null;
  readonly changedRegs: ReadonlySet<Reg>;
  readonly changedFp: ReadonlySet<number>;
  readonly changedBytes: ReadonlySet<number>;
}
/** One input line (a number is turned into its decimal text). */
export type InputValue = number | string;
export interface MachineOptions {
  stepLimit?: number;
  /** Input lines for the reading syscalls, one per read (mips-subset.md: one line at a time, as in MARS). */
  input?: InputValue[];
  /** Default true. A replica used for time travel does not need the trace. */
  recordTrace?: boolean;
  /** mips-subset.md: "Delayed branching" setting, off by default (MARS default). */
  delayedBranching?: boolean;
}
export interface MachineSnapshot {
  /** 34 signed values: $0..$31, HI (32), LO (33). */
  regs: number[];
  /** v4: raw bits of $f0..$f31 and the 8 condition flags (bit i = flag i). */
  fp: number[];
  fpFlags: number;
  pc: number;
  status: Status;
  error: RuntimeError | null;
  console: string;
  steps: number;
  /** Registers changed by the most recent instruction. */
  changedRegs: ReadonlySet<Reg>;
  /** FP registers (0..31) changed by the most recent instruction. */
  changedFp: ReadonlySet<number>;
  /** Byte addresses written by the most recent instruction. */
  changedBytes: ReadonlySet<number>;
}

const hex = (a: number): string => `0x${(a >>> 0).toString(16).padStart(8, '0')}`;

export class Machine {
  readonly stepLimit: number;
  private state!: CpuState;
  private inputValues: string[];
  private traceList: TraceEntry[] = [];
  private statusValue: Status = 'ready';
  private errorValue: RuntimeError | null = null;
  private steps = 0;
  private lastLine: number | null = null;
  private readonly recordTrace: boolean;
  readonly delayedBranching: boolean;
  /** With delayed branching: where execution continues after the delay slot now running, or null. */
  private delayTarget: number | null = null;
  private changedRegs = new Set<Reg>();
  private changedBytes = new Set<number>();
  private changedFp = new Set<number>();

  constructor(readonly program: Program, opts: MachineOptions = {}) {
    this.stepLimit = opts.stepLimit ?? DEFAULT_STEP_LIMIT;
    this.recordTrace = opts.recordTrace ?? true;
    this.delayedBranching = opts.delayedBranching ?? program.delayedBranching ?? false;
    this.inputValues = (opts.input ?? []).map(String);
    this.reset();
  }

  get status(): Status {
    return this.statusValue;
  }

  get error(): RuntimeError | null {
    return this.errorValue;
  }

  get trace(): readonly TraceEntry[] {
    return this.traceList;
  }

  get registers(): Registers {
    return this.state.regs;
  }
  get fpRegisters(): FpRegisters {
    return this.state.fp;
  }

  get memory(): Memory {
    return this.state.mem;
  }

  get consoleText(): string {
    return this.state.console.join('');
  }

  get consoleChunks(): readonly string[] {
    return this.state.console;
  }

  /** Input values provided but not yet read by syscall 5. */
  get pendingInput(): number {
    return this.state.input.values.length - this.state.input.next;
  }

  /** Instructions executed so far. */
  get stepCount(): number {
    return this.steps;
  }
  /** Every input value provided so far (kept across reset). */
  get inputs(): readonly string[] {
    return this.inputValues;
  }
  /** A fresh machine on the same program and input that does not keep a trace, for time travel. */
  replica(): Machine {
    return new Machine(this.program, { stepLimit: this.stepLimit, input: [...this.inputValues], recordTrace: false, delayedBranching: this.delayedBranching });
  }
  /** $a0 of an exit through syscall 17, or null (syscall 10 or still running). */
  get exitCode(): number | null {
    return this.state.exitCode;
  }
  /** The syscall service the machine is waiting on, or null when it is not waiting for input. */
  get waitingService(): number | null {
    return this.statusValue === 'awaiting-input' ? this.state.regs.get(2) : null;
  }
  get isStopped(): boolean {
    return this.statusValue === 'exited' || this.statusValue === 'error' || this.statusValue === 'limit';
  }

  /** Source line of the next instruction to execute, or null when the PC is outside the program. */
  get currentLine(): number | null {
    return this.instructionAt(this.state.regs.pc)?.line ?? null;
  }

  reset(): void {
    const regs = Registers.initial(this.program.entry);
    const mem = new Memory();
    mem.loadBytes(this.program.data.base, this.program.data.bytes);
    this.state = { regs, fp: new FpRegisters(), mem, console: [], input: { values: this.inputValues, next: 0 }, heap: HEAP_BASE, exitCode: null };
    this.traceList = [];
    this.statusValue = 'ready';
    this.errorValue = null;
    this.steps = 0;
    this.lastLine = null;
    this.delayTarget = null;
    this.changedFp = new Set();
    this.changedRegs = new Set();
    this.changedBytes = new Set();
  }
  /** Copies the whole machine state. */
  checkpoint(): Checkpoint {
    return {
      steps: this.steps,
      regs: this.state.regs.clone(),
      fp: this.state.fp.clone(),
      mem: this.state.mem.clone(),
      console: [...this.state.console],
      inputNext: this.state.input.next,
      heap: this.state.heap,
      exitCode: this.state.exitCode,
      delayTarget: this.delayTarget,
      status: this.statusValue,
      error: this.errorValue,
      lastLine: this.lastLine,
      changedRegs: new Set(this.changedRegs),
      changedFp: new Set(this.changedFp),
      changedBytes: new Set(this.changedBytes),
    };
  }
  /** Returns to a checkpoint taken from this machine or from a replica of it. The trace is not rewound (replicas keep none). */
  restore(cp: Checkpoint): void {
    this.state = { regs: cp.regs.clone(), fp: cp.fp.clone(), mem: cp.mem.clone(), console: [...cp.console], input: { values: this.inputValues, next: cp.inputNext }, heap: cp.heap, exitCode: cp.exitCode };
    this.steps = cp.steps;
    this.statusValue = cp.status;
    this.errorValue = cp.error;
    this.lastLine = cp.lastLine;
    this.delayTarget = cp.delayTarget;
    this.changedRegs = new Set(cp.changedRegs);
    this.changedFp = new Set(cp.changedFp);
    this.changedBytes = new Set(cp.changedBytes);
    if (this.recordTrace) this.traceList = this.traceList.slice(0, cp.steps);
  }
  /** A canonical text of the observable state, equal for equal states (used by tests and time travel). */
  digest(): string {
    return JSON.stringify({
      regs: this.state.regs.values(),
      fp: this.state.fp.values(),
      fpFlags: this.state.fp.flags,
      pc: this.state.regs.pc,
      mem: this.state.mem.entries(),
      console: this.consoleText,
      status: this.statusValue,
      error: this.errorValue,
      steps: this.steps,
      inputNext: this.state.input.next,
      heap: this.state.heap,
      exitCode: this.state.exitCode,
      delayTarget: this.delayTarget,
    });
  }

  /** Queues one input line (syscalls 5, 6, 7) and resumes an awaiting machine. */
  provideInput(value: InputValue): void {
    this.inputValues.push(String(value));
    if (this.statusValue === 'awaiting-input') this.statusValue = 'running';
  }

  step(): StepOutcome {
    return this.outcome(this.stepOnce() ? 1 : 0);
  }

  /** Executes up to `budget` instructions; status stays 'running' if only the budget ran out. */
  run(budget = Number.POSITIVE_INFINITY): StepOutcome {
    let executed = 0;
    while (executed < budget && this.stepOnce()) executed += 1;
    return this.outcome(executed);
  }

  snapshot(): MachineSnapshot {
    return {
      regs: this.state.regs.values(),
      fp: this.state.fp.values(),
      fpFlags: this.state.fp.flags,
      pc: this.state.regs.pc,
      status: this.statusValue,
      error: this.errorValue,
      console: this.consoleText,
      steps: this.steps,
      changedRegs: new Set(this.changedRegs),
      changedFp: new Set(this.changedFp),
      changedBytes: new Set(this.changedBytes),
    };
  }

  private outcome(executed: number): StepOutcome {
    return { status: this.statusValue, executed, error: this.errorValue };
  }

  private instructionAt(pc: number) {
    const offset = pc - this.program.textBase;
    if (offset < 0 || offset % 4 !== 0) return undefined;
    return this.program.text[offset / 4];
  }

  private fail(error: RuntimeError, status: Status = 'error'): false {
    this.statusValue = status;
    this.errorValue = error;
    return false;
  }

  /** Executes one instruction. Returns true if one was executed. */
  private stepOnce(): boolean {
    if (this.isStopped) return false;
    if (this.statusValue === 'awaiting-input' && this.state.input.next >= this.state.input.values.length) return false;

    const regs = this.state.regs;
    const instr = this.instructionAt(regs.pc);
    if (instr === undefined) {
      const line = this.lastLine ?? this.program.text[this.program.text.length - 1]?.line ?? 1;
      const m = this.program.text.length === 0 ? coded('rt.noInstructions') : coded('rt.leftProgram', { addr: hex(regs.pc) });
      return this.fail({ kind: 'memory', line, message: m.message, code: m.code, args: m.args });
    }
    if (this.steps >= this.stepLimit) {
      return this.fail(
        { kind: 'limit', line: instr.line, ...fields(coded('rt.stepLimit', { n: this.stepLimit })) },
        'limit',
      );
    }

    const inSlot = this.delayTarget !== null;
    const transfer = (k: string): boolean => k === 'branch' || k === 'jump' || k === 'jr';
    if (inSlot && transfer(kindOf(instr.op))) {
      return this.fail({ kind: 'delay-slot', line: instr.line, ...fields(coded('rt.delaySlot')) });
    }
    const before = regs.values();
    const fpBefore = this.state.fp.values();
    let result;
    try {
      result = execute(instr, this.state, this.steps, { delayed: this.delayedBranching });
    } catch (e) {
      if (e instanceof Fault) return this.fail({ kind: e.kind, line: instr.line, message: e.message, code: e.code, args: e.args });
      throw e;
    }
    if (result.kind === 'await-input') {
      this.statusValue = 'awaiting-input';
      return false;
    }

    if (this.recordTrace) this.traceList.push(result.entry);
    this.lastLine = instr.line;
    if (this.delayedBranching && transfer(result.entry.kind)) {
      // The next sequential instruction (the delay slot) runs first; then execution goes on at the target,
      // or after the slot when the branch was not taken.
      this.delayTarget = result.entry.taken ? result.nextPc : (instr.pc + 8) >>> 0;
      regs.pc = (instr.pc + 4) >>> 0;
    } else if (inSlot) {
      regs.pc = this.delayTarget!;
      this.delayTarget = null;
    } else regs.pc = result.nextPc;
    this.steps += 1;
    const after = regs.values();
    this.changedRegs = new Set();
    for (let r = 0; r < REGISTER_COUNT; r++) if (before[r] !== after[r]) this.changedRegs.add(r);
    this.changedFp = new Set();
    const fpAfter = this.state.fp.values();
    for (let r = 0; r < 32; r++) if (fpBefore[r] !== fpAfter[r]) this.changedFp.add(r);
    this.changedBytes = new Set();
    if (result.stored !== null) {
      for (let i = 0; i < result.stored.size; i++) this.changedBytes.add((result.stored.addr + i) >>> 0);
    }
    this.statusValue = result.exit ? 'exited' : 'running';
    return true;
  }
}
