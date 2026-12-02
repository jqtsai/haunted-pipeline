// v10 requirement 3 (.kiro/specs/haunted-pipeline-v10-rooms, property P10): the start view offers a move only when the
// result stays the same. Before the fix it offered any swap that saved ticks with the same instruction count.
import { describe, expect, it } from 'vitest';
import { START_SOURCE } from '../../../src/examples';
import { planFix } from '../../../src/ui/start/view';

const TRAP = `main:   li    $t0, 6
        sw    $t0, 0($sp)
        lw    $t1, 0($sp)
        add   $t2, $t1, $t1
        add   $t3, $t2, $t2
        li    $v0, 10
        syscall`;

describe('planFix keeps the answer', () => {
  it('offers no move when the swap of lines 4 and 5 changes the answer (it used to offer "move line 5 up")', () => {
    const p = planFix(TRAP);
    expect(p.ok).toBe(true);
    if (p.ok) expect(p.value.fix).toBeNull();
  });
  it('still offers the move for the guided demo (room 1)', () => {
    const p = planFix(START_SOURCE);
    expect(p.ok && p.value.fix !== null).toBe(true);
  });
});
