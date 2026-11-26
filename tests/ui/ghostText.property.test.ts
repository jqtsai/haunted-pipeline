// P19 (tasks.md 20.2): ghost sentences. (R9.6)
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { ghostText, consumerName, KIND_LABEL } from '../../src/ui/ghostText';
import { simulatePipeline, type Hazard, type HazardKind } from '../../src/core/pipeline';
import { OPS, registerName, type Op } from '../../src/core/isa';
import { arbProgram } from '../helpers/arbProgram';
import { runSource } from '../helpers/run';

const ops = Object.keys(OPS) as Op[];
const BRANCHES = ['beq', 'bne', 'blez', 'bgtz', 'bltz', 'bgez', 'bc1t', 'bc1f'];

const hazardArb: fc.Arbitrary<Hazard> = fc
  .record({
    kind: fc.constantFrom<HazardKind>('raw', 'load-use', 'branch-data', 'control'),
    producerLine: fc.integer({ min: 1, max: 5000 }),
    consumerLine: fc.integer({ min: 1, max: 5000 }),
    register: fc.integer({ min: 1, max: 33 }),
    producerOp: fc.constantFrom(...ops),
    consumerOp: fc.constantFrom(...ops),
    cyclesLost: fc.integer({ min: 1, max: 2 }),
    wouldForwardingFix: fc.boolean(),
    atCycle: fc.nat(),
    producerSeq: fc.nat(),
    consumerSeq: fc.nat(),
  })
  .map((h) => (h.kind === 'control' ? { ...h, register: null, cyclesLost: h.cyclesLost === 1 ? 1 : 3, wouldForwardingFix: false } : h));

function expectedSubject(h: Hazard): string {
  if (h.kind === 'control' || h.kind === 'mispredict') {
    if (h.producerOp === 'bne' && (h.producerPseudo === 'div' || h.producerPseudo === 'rem')) return `The ${h.producerPseudo} on line ${h.producerLine}`;
    if (BRANCHES.includes(h.producerOp)) return `The branch on line ${h.producerLine}`;
    if (h.producerOp === 'jr') return `The jr on line ${h.producerLine}`;
    return `The jump on line ${h.producerLine}`;
  }
  if (h.consumerOp === 'bne' && (h.consumerPseudo === 'div' || h.consumerPseudo === 'rem')) return `The zero check of the ${h.consumerPseudo} on line ${h.consumerLine}`;
  if (BRANCHES.includes(h.consumerOp)) return `The branch on line ${h.consumerLine}`;
  if (h.consumerOp === 'jr') return `The jr on line ${h.consumerLine}`;
  if (h.consumerOp === 'sw' || h.consumerOp === 'sb') return `The store on line ${h.consumerLine}`;
  if (h.consumerOp === 'syscall') return `The syscall on line ${h.consumerLine}`;
  return `Line ${h.consumerLine}`;
}

function check(h: Hazard, forwarding: boolean): void {
  const s = ghostText(h, { forwarding });
  // One sentence: starts with the kind in plain words, ends with a single period.
  expect(s.startsWith(`${KIND_LABEL[h.kind]}: `)).toBe(true);
  expect(s.endsWith('.')).toBe(true);
  expect(s.slice(0, -1)).not.toMatch(/\.\s/);
  // Both lines, as whole numbers.
  // ("Line N" at the start of the subject is capitalized, so compare case-insensitively.)
  expect(s).toMatch(new RegExp(`line ${h.producerLine}\\b`, 'i'));
  expect(s).toMatch(new RegExp(`line ${h.consumerLine}\\b`, 'i'));
  // Register name when there is one.
  if (h.register !== null) expect(s).toContain(registerName(h.register));
  if (h.register === 32) expect(s).toContain('$hi');
  if (h.register === 33) expect(s).toContain('$lo');
  // Cycle count with the right plural.
  expect(s).toContain(h.cyclesLost === 1 ? '1 cycle' : `${h.cyclesLost} cycles`);
  if (h.cyclesLost === 1) expect(s).not.toContain('1 cycles');
  // "forwarding" whenever forwarding would fix it.
  if (h.wouldForwardingFix) expect(s.toLowerCase()).toContain('forwarding would fix this');
  // The subject names the consumer (or the transfer) correctly.
  expect(s.slice(KIND_LABEL[h.kind].length + 2).startsWith(expectedSubject(h))).toBe(true);
  // A store behind a load says it needs the loaded value in EX.
  if (h.kind === 'load-use' && (h.consumerOp === 'sw' || h.consumerOp === 'sb')) {
    expect(s).toContain(`needs the loaded value of ${registerName(h.register!)} in EX`);
  }
}

describe('P19: ghost sentences', () => {
  it('for arbitrary hazards, with forwarding on and off', () => {
    // R9.5: wouldForwardingFix is only ever true while forwarding is off.
    fc.assert(fc.property(hazardArb, fc.boolean(), (h, fwd) => check(fwd ? { ...h, wouldForwardingFix: false } : h, fwd)), { numRuns: 3000 });
  });

  it('for every hazard the pipeline produces on generated programs', () => {
    fc.assert(fc.property(arbProgram({ maxItems: 40 }), fc.boolean(), (src, fwd) => {
      for (const branchResolution of ['ID', 'MEM'] as const) {
        // v4: mispredict ghosts too (1-bit and 2-bit predictors with a small table).
        for (const predictor of [undefined, { kind: '1bit' as const, entries: 4 }, { kind: '2bit' as const, entries: 2 }]) {
          const cfg = { forwarding: fwd, branchResolution, ...(predictor === undefined ? {} : { predictor }) };
          for (const h of simulatePipeline(runSource(src).trace, cfg).hazards) {
            check(h, fwd);
            if (h.kind === 'mispredict' && h.producerPseudo !== 'div' && h.producerPseudo !== 'rem') expect(ghostText(h, { forwarding: fwd })).toMatch(/was predicted (not )?taken by the branch predictor \((1-bit|2-bit counters), table entry \d+\)/);
          }
        }
      }
    }), { numRuns: 100 });
  });

  it('reads naturally for the common cases', () => {
    const base = { atCycle: 3, producerSeq: 0, consumerSeq: 1 };
    expect(ghostText({ ...base, kind: 'raw', producerLine: 5, consumerLine: 6, register: 8, producerOp: 'addi', consumerOp: 'add', cyclesLost: 2, wouldForwardingFix: true }, { forwarding: false }))
      .toBe('Data hazard: Line 6 needs $t0 from line 5 before it is written back, so the pipeline waited 2 cycles; forwarding would fix this.');
    expect(ghostText({ ...base, kind: 'load-use', producerLine: 6, consumerLine: 7, register: 9, producerOp: 'lw', consumerOp: 'sw', cyclesLost: 1, wouldForwardingFix: false }, { forwarding: true }))
      .toBe('Load-use hazard: The store on line 7 needs the loaded value of $t1 in EX right after the load on line 6, and even with forwarding the value is not ready yet, so the pipeline waited 1 cycle.');
    expect(ghostText({ ...base, kind: 'branch-data', producerLine: 8, consumerLine: 9, register: 31, producerOp: 'lw', consumerOp: 'jr', cyclesLost: 2, wouldForwardingFix: false }, { forwarding: true }))
      .toBe('Branch data hazard: The jr on line 9 needs $ra from line 8 to know where to jump in ID, so the pipeline waited 2 cycles.');
    expect(ghostText({ ...base, kind: 'control', producerLine: 9, consumerLine: 4, register: null, producerOp: 'bne', consumerOp: 'add', cyclesLost: 1, wouldForwardingFix: false }, { forwarding: true }))
      .toBe('Control hazard: The branch on line 9 was taken, so the instruction fetched after it was thrown away (1 cycle lost) and execution continued at line 4.');
    expect(ghostText({ ...base, kind: 'control', producerLine: 9, consumerLine: 4, register: null, producerOp: 'bne', consumerOp: 'add', cyclesLost: 3, wouldForwardingFix: false }, { forwarding: true }))
      .toBe('Control hazard: The branch on line 9 was taken, so the 3 instructions fetched after it were thrown away (3 cycles lost) and execution continued at line 4.');
    expect(consumerName('syscall', 3)).toBe('the syscall on line 3');
  });
});
