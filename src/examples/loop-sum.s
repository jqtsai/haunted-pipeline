# Loop sum: adds 1 + 2 + ... + 10 and prints the total (55).
#
# Ghosts to look for:
#   - `ble` expands to `slt $at, ...` + `beq $at, ...`. The branch needs $at from the slt right
#     before it, and branches decide in ID, so each pass waits 1 cycle (branch-data).
#   - Every taken `ble` throws away the instruction fetched after it (control, 1 cycle).
# Turn forwarding off to see the add/addi results wait for write-back as well.

        .text
        .globl main
main:   li    $t0, 0            # sum = 0
        li    $t1, 1            # i = 1
        li    $t2, 10           # last value to add
loop:   add   $t0, $t0, $t1     # sum = sum + i
        addi  $t1, $t1, 1       # i = i + 1
        ble   $t1, $t2, loop    # repeat while i <= 10

        move  $a0, $t0          # print the sum
        li    $v0, 1
        syscall
        li    $v0, 10           # exit
        syscall
