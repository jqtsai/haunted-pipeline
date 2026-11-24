# Array copy: copies 8 words from src to dst with lw and sw, then prints a message.
#
# Ghosts to look for:
#   - `sw $t3` right after `lw $t3`: the store needs the loaded value in EX, so even with
#     forwarding the pipeline waits 1 cycle (load-use). Moving one `addiu` between them fixes it.
#   - `bnez $t2` right after `addiu $t2`: the branch decides in ID and waits 1 cycle.

        .data
src:    .word 3, 1, 4, 1, 5, 9, 2, 6
dst:    .space 32
n:      .word 8
done:   .asciiz "Copied 8 words.\n"

        .text
        .globl main
main:   la    $t0, src          # source pointer
        la    $t1, dst          # destination pointer
        lw    $t2, n            # words left to copy
copy:   lw    $t3, 0($t0)       # load one word
        sw    $t3, 0($t1)       # store it (uses $t3 right after the load)
        addiu $t0, $t0, 4
        addiu $t1, $t1, 4
        addiu $t2, $t2, -1
        bnez  $t2, copy         # repeat until no words are left

        la    $a0, done
        li    $v0, 4
        syscall
        li    $v0, 10
        syscall
