# Load-use hazard demo: adds two numbers from memory and prints 42.
#
# The `add` on line 18 uses $t1 in the very next instruction after `lw $t1` loads it. A load
# only has its value at the end of MEM, so even with forwarding the add waits 1 cycle.
# That is the ghost on the timeline.
#
# Exorcism: move `li $t3, 100` (line 19) up between the second lw and the add. The add then
# runs one instruction later, the loaded value can be forwarded in time, the ghost disappears
# and the program takes 1 cycle less. The result is the same.

        .data
a:      .word 20
b:      .word 22
        .text
main:   la    $s0, a            # base address of a and b
        lw    $t0, 0($s0)       # $t0 = a
        lw    $t1, 4($s0)       # $t1 = b
        add   $t2, $t0, $t1     # needs $t1 right away: 1 stall
        li    $t3, 100          # independent work that could fill the gap
        sub   $t4, $t3, $t2     # 100 - 42

        move  $a0, $t2          # print a + b
        li    $v0, 1
        syscall
        li    $v0, 10
        syscall
