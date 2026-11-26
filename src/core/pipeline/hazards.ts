// Hazard records.
//
// mips-subset.md, "Pipeline timing model":
//   - Every stall/flush records a Hazard {kind, producerLine, consumerLine, register, cyclesLost,
//     wouldForwardingFix}.
//   - Load-use hazard: 1 stall even with forwarding.
//   - Branches (and jr) read in ID; a taken branch or a jump flushes 1 instruction.
//
// Kinds (R9.2): `load-use` when the producer is a load and the consumer reads in EX (including a
// store or syscall); `branch-data` when the consumer reads in ID (branches, jr); `raw` otherwise;
// `control` for a flush.

import type { Reg } from '../isa';
import type { TraceEntry } from '../cpu/trace';
import type { Hazard } from './types';
import type { Prediction } from './predictor';

export function stallHazard(
  producer: TraceEntry,
  consumer: TraceEntry,
  register: Reg,
  cyclesLost: number,
  atCycle: number,
  wouldForwardingFix: boolean,
  /** The stage the consumer reads in under the current setting (a branch reads in EX when decided in MEM). */
  readStage: 'EX' | 'ID' = consumer.readStage,
): Hazard {
  const kind = readStage === 'ID' ? 'branch-data' : producer.kind === 'load' ? 'load-use' : 'raw';
  const from = consumer.instr.fromPseudo?.split(/\s+/)[0]?.toLowerCase();
  return {
    ...(from === undefined ? {} : { consumerPseudo: from }),
    kind,
    producerLine: producer.line,
    consumerLine: consumer.line,
    register,
    producerOp: producer.op,
    consumerOp: consumer.op,
    cyclesLost,
    wouldForwardingFix,
    atCycle,
    producerSeq: producer.seq,
    consumerSeq: consumer.seq,
  };
}

/** A taken branch or jump `transfer` flushed the instruction fetched after it; `next` runs instead. */
export function controlHazard(transfer: TraceEntry, next: TraceEntry, atCycle: number, cyclesLost = 1, prediction?: Prediction): Hazard {
  const from = transfer.instr.fromPseudo?.split(/\s+/)[0]?.toLowerCase();
  return {
    ...(from === undefined ? {} : { producerPseudo: from }),
    ...(prediction === undefined ? {} : { prediction }),
    kind: prediction === undefined ? 'control' : 'mispredict',
    producerLine: transfer.line,
    consumerLine: next.line,
    register: null,
    producerOp: transfer.op,
    consumerOp: next.op,
    cyclesLost,
    wouldForwardingFix: false,
    atCycle,
    producerSeq: transfer.seq,
    consumerSeq: next.seq,
  };
}
