import { assemble, type Program } from '../../src/core/assembler';
import { Machine } from '../../src/core/cpu/machine';

export function assembleOk(src: string, opts: { delayedBranching?: boolean } = {}): Program {
  const r = assemble(src, opts);
  if (!r.ok) throw new Error(`assembly failed:\n${src}\n${JSON.stringify(r.errors, null, 1)}`);
  return r.program;
}

/** Assembles and runs to a stop. */
export function runSource(src: string, opts: { input?: (number | string)[]; stepLimit?: number } = {}): Machine {
  const m = new Machine(assembleOk(src), opts);
  m.run();
  return m;
}

/** Comparable final state of a machine (registers, PC, memory, console, status, error). */
export function machineState(m: Machine) {
  return {
    regs: m.registers.values(),
    fp: m.fpRegisters.values(),
    fpFlags: m.fpRegisters.flags,
    pc: m.registers.pc,
    memory: m.memory.entries(),
    console: m.consoleText,
    status: m.status,
    error: m.error,
  };
}
