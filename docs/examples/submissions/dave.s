# Sum of n integers (does not assemble: a typo in a register name).
        .text
main:   li    $v0, 5
        syscall
        move  $t0, $v9
        li    $v0, 10
        syscall
