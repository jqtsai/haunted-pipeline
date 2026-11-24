// Exorcism challenges (v2 R7): short programs with too many ghosts. The student edits the code;
// a level passes when the console output equals `expectedOutput` and the cycle count with
// forwarding ON and branches decided in ID is at most `targetCycles`.
//
// mips-subset.md, "Pipeline timing model": load-use costs 1 stall even with forwarding; a branch
// that depends on the immediately preceding ALU result stalls 1 cycle, on a load 2 cycles; a taken
// branch flushes 1 instruction. Each `reference` is a stored solution that reaches the target by
// reordering (tests/examples/challenges.test.ts proves every level solvable and unsolved at the start).

export type ChallengeTopic = 'load-use' | 'branch-data' | 'loop' | 'mixed';

export interface Challenge {
  id: string;
  title: string;
  topic: ChallengeTopic;
  /** What the student has to do, in one or two sentences. */
  goal: string;
  /** A nudge that does not give the answer away. */
  hint: string;
  /** The starting program (too many ghosts). */
  source: string;
  /** A stored solution that passes. */
  reference: string;
  expectedOutput: string;
  /** Cycles allowed (forwarding on, branch decided in ID). */
  targetCycles: number;
}

const EXIT = `  li $v0, 10
  syscall`;

export const CHALLENGES: readonly Challenge[] = [
  {
    id: 'level-1-load-use',
    title: 'Level 1: Load-use',
    topic: 'load-use',
    goal: 'The add right after the load has to wait. Reorder the code so no ghost appears; the output must stay 19.',
    hint: 'Some line below the add does not need the loaded value. Let it run while the load finishes.',
    source: `# Level 1: load-use
.data
val: .word 7
.text
main:
  la   $a1, val
  lw   $t0, 0($a1)
  addu $t1, $t0, $t0     # waits for the load
  addiu $s0, $zero, 5    # does not need $t0
  addu $t2, $t1, $s0
  move $a0, $t2
  li   $v0, 1
  syscall
${EXIT}
`,
    reference: `# Level 1: load-use (solution)
.data
val: .word 7
.text
main:
  la   $a1, val
  lw   $t0, 0($a1)
  addiu $s0, $zero, 5
  addu $t1, $t0, $t0
  addu $t2, $t1, $s0
  move $a0, $t2
  li   $v0, 1
  syscall
${EXIT}
`,
    expectedOutput: '19',
    targetCycles: 15,
  },
  {
    id: 'level-2-branch-data',
    title: 'Level 2: Branch data',
    topic: 'branch-data',
    goal: 'The loop branch waits for the counter every time around. Reorder the loop body so the branch does not wait; the output must stay 24.',
    hint: 'A branch decides in ID, so it needs its register one instruction earlier than an add would.',
    source: `# Level 2: branch data
.text
main:
  li   $t0, 8            # counter
  li   $t1, 3
  li   $s0, 0
loop:
  addu $s0, $s0, $t1
  addiu $t0, $t0, -1     # the branch needs this right away
  bne  $t0, $zero, loop
  move $a0, $s0
  li   $v0, 1
  syscall
${EXIT}
`,
    reference: `# Level 2: branch data (solution)
.text
main:
  li   $t0, 8
  li   $t1, 3
  li   $s0, 0
loop:
  addiu $t0, $t0, -1
  addu $s0, $s0, $t1
  bne  $t0, $zero, loop
  move $a0, $s0
  li   $v0, 1
  syscall
${EXIT}
`,
    expectedOutput: '24',
    targetCycles: 43,
  },
  {
    id: 'level-3-loop',
    title: 'Level 3: Array loop',
    topic: 'loop',
    goal: 'Summing an array stalls twice per trip around the loop. Reorder the loop body to remove both ghosts; the output must stay 36.',
    hint: 'One ghost is a load-use, the other is the branch waiting for the counter. Each has a line that can move.',
    source: `# Level 3: array loop
.data
arr: .word 1, 2, 3, 4, 5, 6, 7, 8
.text
main:
  la   $a1, arr
  li   $t0, 8
  li   $s0, 0
loop:
  lw   $t1, 0($a1)
  addu $s0, $s0, $t1     # waits for the load
  addiu $a1, $a1, 4
  addiu $t0, $t0, -1
  bne  $t0, $zero, loop  # waits for the counter
  move $a0, $s0
  li   $v0, 1
  syscall
${EXIT}
`,
    reference: `# Level 3: array loop (solution)
.data
arr: .word 1, 2, 3, 4, 5, 6, 7, 8
.text
main:
  la   $a1, arr
  li   $t0, 8
  li   $s0, 0
loop:
  lw   $t1, 0($a1)
  addiu $t0, $t0, -1
  addu $s0, $s0, $t1
  addiu $a1, $a1, 4
  bne  $t0, $zero, loop
  move $a0, $s0
  li   $v0, 1
  syscall
${EXIT}
`,
    expectedOutput: '36',
    targetCycles: 60,
  },
  {
    id: 'level-4-two-loads',
    title: 'Level 4: Two loads',
    topic: 'load-use',
    goal: 'Both loads are used right away. Interleave the lines so neither add waits; the output must stay 18.',
    hint: 'Start both loads first, then use them in the same order.',
    source: `# Level 4: two loads
.data
pair: .word 4, 5
.text
main:
  la   $a1, pair
  lw   $t0, 0($a1)
  addu $s0, $t0, $t0     # waits
  lw   $t1, 4($a1)
  addu $s1, $t1, $t1     # waits
  addu $a0, $s0, $s1
  li   $v0, 1
  syscall
${EXIT}
`,
    reference: `# Level 4: two loads (solution)
.data
pair: .word 4, 5
.text
main:
  la   $a1, pair
  lw   $t0, 0($a1)
  lw   $t1, 4($a1)
  addu $s0, $t0, $t0
  addu $s1, $t1, $t1
  addu $a0, $s0, $s1
  li   $v0, 1
  syscall
${EXIT}
`,
    expectedOutput: '18',
    targetCycles: 15,
  },
  {
    id: 'level-5-string-length',
    title: 'Level 5: String length',
    topic: 'mixed',
    goal: 'The loop tests a byte it has only just loaded and jumps back every time. Restructure it to wait less; the output must stay 14.',
    hint: 'Do the counting while the load finishes, then test the byte at the bottom of the loop. Fix the count afterwards.',
    source: `# Level 5: string length
.data
msg: .asciiz "pipeline ghost"
.text
main:
  la   $a1, msg
  li   $s0, 0
loop:
  lb   $t1, 0($a1)
  beq  $t1, $zero, done  # waits for the load
  addiu $a1, $a1, 1
  addiu $s0, $s0, 1
  j    loop              # always flushes
done:
  move $a0, $s0
  li   $v0, 1
  syscall
${EXIT}
`,
    reference: `# Level 5: string length (solution)
.data
msg: .asciiz "pipeline ghost"
.text
main:
  la   $a1, msg
  li   $s0, -1
loop:
  lb   $t1, 0($a1)
  addiu $a1, $a1, 1
  addiu $s0, $s0, 1
  bne  $t1, $zero, loop
done:
  move $a0, $s0
  li   $v0, 1
  syscall
${EXIT}
`,
    expectedOutput: '14',
    targetCycles: 86,
  },
];

export function findChallenge(id: string): Challenge | undefined {
  return CHALLENGES.find((c) => c.id === id);
}
