# Sum of n integers, correct but slow: it multiplies by 1 through a loop of additions per number.
        .text
main:   li    $v0, 5
        syscall
        move  $t0, $v0
        li    $t1, 0
loop:   blez  $t0, done
        li    $v0, 5
        syscall
        li    $t2, 20           # waste 20 loop iterations per number
spin:   addiu $t2, $t2, -1
        bgtz  $t2, spin
        addu  $t1, $t1, $v0
        addiu $t0, $t0, -1
        j     loop
done:   move  $a0, $t1
        li    $v0, 1
        syscall
        li    $v0, 11
        li    $a0, 10
        syscall
        li    $v0, 10
        syscall
