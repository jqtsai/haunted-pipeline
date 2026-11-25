// Haunted Cache challenges (v4 R4.6). A level passes when the console output equals `expectedOutput`
// and the number of data-cache misses with the level's cache is at most `targetMisses`.
// design.md section 5: level 1 walks a 2-D array column by column (fix: swap the loops), level 2 copies
// an array whose destination maps onto the same sets as the source (fix: pad between the arrays).
// tests/examples/cacheChallenges.test.ts proves each level starts unsolved and its reference passes.
import type { CacheConfig } from '../core/cache';

export interface CacheChallenge {
  id: string;
  cache: CacheConfig;
  source: string;
  reference: string;
  expectedOutput: string;
  targetMisses: number;
}
/** Both levels use a small direct-mapped cache, so the misses are easy to count by hand. */
export const LEVEL_CACHE: CacheConfig = { ways: 1, sizeBytes: 64, blockBytes: 16, policy: 'write-back', hitTime: 1, missPenalty: 20 };

const matrix = Array.from({ length: 8 }, (_, i) => `       .word ${Array.from({ length: 8 }, (_, j) => i * 8 + j + 1).join(', ')}`).join('\n');
const walk = (outer: string, inner: string, comment: string) => `# Cache level 1: walk the matrix
# Sums an 8 x 8 matrix of words (row-major in memory: a row is 32 bytes, 2 blocks).
# ${comment}
        .data              # starts at 0x10010000, a block boundary
m:
${matrix}
        .text
main:   la    $s0, m
        li    $t2, 0              # sum
        li    ${outer}, 0
outer:  li    ${inner}, 0
inner:  sll   $t3, $t0, 3         # i * 8
        addu  $t3, $t3, $t1       # + j
        sll   $t3, $t3, 2         # * 4 bytes
        addu  $t3, $t3, $s0
        lw    $t4, 0($t3)
        addu  $t2, $t2, $t4
        addiu ${inner}, ${inner}, 1
        blt   ${inner}, 8, inner
        addiu ${outer}, ${outer}, 1
        blt   ${outer}, 8, outer
        move  $a0, $t2
        li    $v0, 1
        syscall
        li    $v0, 10
        syscall
`;
const copy = (pad: string) => `# Cache level 2: copy an array
# Copies 16 words from src to dst, then prints the sum of dst.${pad === '' ? '' : '\n# (solution: dst moved one block further)'}
        .data              # starts at 0x10010000, a block boundary
src:    .word 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16
${pad}dst:    .space 64
        .text
main:   la    $s0, src
        la    $s1, dst
        li    $t0, 0
copy:   sll   $t1, $t0, 2
        addu  $t2, $s0, $t1
        lw    $t3, 0($t2)
        addu  $t2, $s1, $t1
        sw    $t3, 0($t2)
        addiu $t0, $t0, 1
        blt   $t0, 16, copy
        li    $t0, 0
        li    $t4, 0
sum:    sll   $t1, $t0, 2
        addu  $t2, $s1, $t1
        lw    $t3, 0($t2)
        addu  $t4, $t4, $t3
        addiu $t0, $t0, 1
        blt   $t0, 16, sum
        move  $a0, $t4
        li    $v0, 1
        syscall
        li    $v0, 10
        syscall
`;
export const CACHE_CHALLENGES: readonly CacheChallenge[] = [
  {
    id: 'cache-1-walk',
    cache: LEVEL_CACHE,
    source: walk('$t1', '$t0', 'The outer loop runs over columns (j) and the inner loop over rows (i).'),
    reference: walk('$t0', '$t1', 'Solution: rows (i) outside, columns (j) inside, so the walk follows memory order.'),
    expectedOutput: '2080',
    targetMisses: 16,
  },
  {
    id: 'cache-2-copy',
    cache: LEVEL_CACHE,
    source: copy(''),
    reference: copy('pad:    .space 16\n'),
    expectedOutput: '136',
    targetMisses: 12,
  },
];
export const findCacheChallenge = (id: string): CacheChallenge | undefined => CACHE_CHALLENGES.find((c) => c.id === id);
