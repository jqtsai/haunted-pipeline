# Sum of n integers: reads n, then n integers, prints the sum and a newline.
        .text
main:   li    $v0, 5
        syscall
        move  $t0, $v0          # n
        li    $t1, 0            # sum
loop:   blez  $t0, done
        li    $v0, 5
        syscall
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
