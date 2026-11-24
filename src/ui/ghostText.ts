// One plain-English sentence per hazard (R9.6, design.md §7). Pure, so it is property-tested (P19).
//
// product.md: every hazard appears as a ghost with one sentence naming the two source lines and
// the register involved. The sentence starts with the kind in plain words, then names the
// consumer by what it is: "the branch", "the jr", "the store", "the syscall", or "line N".

import { registerName, type Op } from '../core/isa';
import type { Hazard, HazardKind } from '../core/pipeline';

export const KIND_LABEL: Readonly<Record<HazardKind, string>> = {
  raw: 'Data hazard',
  'load-use': 'Load-use hazard',
  'branch-data': 'Branch data hazard',
  control: 'Control hazard',
};

/** Short text badges shown on ghosts and in the list (R13.3: kinds are not color-only). */
export const KIND_BADGE: Readonly<Record<HazardKind, string>> = {
  raw: 'RAW',
  'load-use': 'LOAD',
  'branch-data': 'BRANCH',
  control: 'FLUSH',
};

const BRANCHES: ReadonlySet<Op> = new Set<Op>(['beq', 'bne', 'blez', 'bgtz', 'bltz', 'bgez']);
const STORES: ReadonlySet<Op> = new Set<Op>(['sw', 'sb']);

const cap = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const cycles = (n: number): string => `${n} cycle${n === 1 ? '' : 's'}`;

/** "the branch on line 9", "the jr on line 9", "the store on line 7", "the syscall on line 8", "line 6". */
export function consumerName(op: Op, line: number): string {
  if (BRANCHES.has(op)) return `the branch on line ${line}`;
  if (op === 'jr') return `the jr on line ${line}`;
  if (STORES.has(op)) return `the store on line ${line}`;
  if (op === 'syscall') return `the syscall on line ${line}`;
  return `line ${line}`;
}

/** Subject of a control hazard: the transfer itself. */
function transferName(op: Op, line: number): string {
  if (BRANCHES.has(op)) return `the branch on line ${line}`;
  if (op === 'jr') return `the jr on line ${line}`;
  return `the jump on line ${line}`;
}

function source(h: Hazard): string {
  return h.producerLine === h.consumerLine
    ? `line ${h.producerLine} (an earlier instruction from the same pseudo-instruction)`
    : `line ${h.producerLine}`;
}

export function ghostText(h: Hazard, config: { forwarding: boolean }): string {
  const label = KIND_LABEL[h.kind];
  const subject = cap(consumerName(h.consumerOp, h.consumerLine));
  const reg = h.register === null ? '' : registerName(h.register);
  const lost = cycles(h.cyclesLost);
  const fix = h.wouldForwardingFix ? '; forwarding would fix this' : '';

  switch (h.kind) {
    case 'raw':
      return `${label}: ${subject} needs ${reg} from ${source(h)} before it is written back, so the pipeline waited ${lost}${fix}.`;

    case 'load-use': {
      const isStore = STORES.has(h.consumerOp);
      const needs = isStore ? `needs the loaded value of ${reg} in EX` : `uses ${reg}`;
      if (config.forwarding) {
        return `${label}: ${subject} ${needs} right after the load on ${source(h)}, and even with forwarding the value is not ready yet, so the pipeline waited ${lost}.`;
      }
      const tail = h.wouldForwardingFix ? fix : '; forwarding would shorten this to 1 cycle but not remove it';
      return `${label}: ${subject} ${needs}, but the load on ${source(h)} has not written it back yet, so the pipeline waited ${lost}${tail}.`;
    }

    case 'branch-data': {
      const purpose = h.consumerOp === 'jr' ? 'to know where to jump in ID' : 'to decide in ID';
      return `${label}: ${subject} needs ${reg} from ${source(h)} ${purpose}, so the pipeline waited ${lost}${fix}.`;
    }

    case 'control': {
      const t = cap(transferName(h.producerOp, h.producerLine));
      const what = BRANCHES.has(h.producerOp) ? 'was taken' : 'changed the PC';
      return `${label}: ${t} ${what}, so ${h.cyclesLost === 1 ? 'the instruction fetched after it was' : `the ${h.cyclesLost} instructions fetched after it were`} thrown away (${lost} lost) and execution continued at line ${h.consumerLine}.`;
    }
  }
}
