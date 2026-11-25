# Sum of n integers (off by one: reads one number too few).
        .text
main:   li    $v0, 5
        syscall
        addiu $t0, $v0, -1      # bug: n - 1
        li    $t1, 0
loop:   blez  $t0, done
        li    $v0, 5
        syscall
        addu  $t1, $t1, $v0
        addiu $t0, $t0, -1
        j     loop
done:   move  $a0, $t1
        li    $v0, 1
        syscall
        li    $v0, 10
        syscall
