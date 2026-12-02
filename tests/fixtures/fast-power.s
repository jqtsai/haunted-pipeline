# fast-power.s: recursive exponentiation by squaring.
# Input: a base b and an exponent e. Prints b^e as a 32-bit signed integer (the
# product wraps modulo 2^32). An exponent of 0 or less gives 1.
#   power(b, 0) = 1
#   power(b, e) = power(b, e / 2)^2, times b when e is odd
        .text
main:   li    $v0, 5
        syscall
        move  $s0, $v0            # b
        li    $v0, 5
        syscall
        move  $a1, $v0            # e
        move  $a0, $s0
        jal   power
        move  $a0, $v0
        li    $v0, 1
        syscall
        li    $v0, 10
        syscall

# power($a0 = b, $a1 = e) -> $v0
power:  addiu $sp, $sp, -12
        sw    $ra, 8($sp)
        sw    $a0, 4($sp)
        sw    $a1, 0($sp)
        blez  $a1, one
        li    $t0, 2
        div   $a1, $a1, $t0       # e / 2
        jal   power
        mul   $v0, $v0, $v0       # square of the half power
        lw    $a1, 0($sp)
        andi  $t1, $a1, 1
        beqz  $t1, leave          # even exponent: done
        lw    $a0, 4($sp)
        mul   $v0, $v0, $a0       # odd exponent: one more factor b
        j     leave
one:    li    $v0, 1
leave:  lw    $ra, 8($sp)
        addiu $sp, $sp, 12
        jr    $ra
