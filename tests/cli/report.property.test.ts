import fc from 'fast-check';
import { describe, it } from 'vitest';
import { analyse, exitCode } from '../../src/cli/report';
import { arbProgram } from '../helpers/arbProgram';
describe('report', () => {
  // C1: analyse never throws, and group counts add up to the number of ghosts.
  it('C1: group counts sum to the ghost total and analyse never throws', () => {
    fc.assert(fc.property(arbProgram(), fc.boolean(), fc.constantFrom('ID', 'MEM'), (src, forwarding, branch) => {
      const r = analyse(src, { forwarding, branch });
      return r.ghosts.groups.reduce((n, g) => n + g.count, 0) === r.ghosts.total;
    }), { numRuns: 100 });
  });
  it('C1: arbitrary text never throws', () => {
    fc.assert(fc.property(fc.string(), (s) => { analyse(s); return true; }), { numRuns: 200 });
  });
  // C2: the exit code is 0 iff the program exited normally.
  it('C2: exit code is 0 iff outcome is exited', () => {
    fc.assert(fc.property(fc.string(), (s) => {
      const r = analyse(s);
      return (exitCode(r) === 0) === (r.outcome === 'exited');
    }), { numRuns: 200 });
  });
});
