# Floating-point edge cases for the differential test (docs/mars-differential.md): Java number text,
# NaN and infinity, conversions with truncation, rounding (half to even), saturation, compares with NaN.
        .data
        .align 3
vals:   .double 0.1, -0.0, 1e300, 2.5, -2.5, 3.5, 1e-310, 123456789.125
fvals:  .float 0.1, 1e-5, 3.4e38, 2.5, -1.5, 16777217, 1e10, 0.5
sp:     .asciiz " "
nl:     .asciiz "\n"
        .text
main:   la    $s0, vals
        la    $s1, fvals
        li    $s2, 0
dloop:  sll   $t0, $s2, 3
        addu  $t0, $t0, $s0
        l.d   $f12, 0($t0)
        li    $v0, 3
        syscall
        jal   space
        cvt.w.d $f2, $f12
        mfc1  $a0, $f2
        li    $v0, 1
        syscall
        jal   space
        round.w.d $f2, $f12
        mfc1  $a0, $f2
        li    $v0, 1
        syscall
        jal   newline
        addiu $s2, $s2, 1
        blt   $s2, 8, dloop
        li    $s2, 0
floop:  sll   $t0, $s2, 2
        addu  $t0, $t0, $s1
        l.s   $f12, 0($t0)
        li    $v0, 2
        syscall
        jal   space
        cvt.w.s $f2, $f12
        mfc1  $a0, $f2
        li    $v0, 1
        syscall
        jal   space
        trunc.w.s $f2, $f12
        mfc1  $a0, $f2
        li    $v0, 1
        syscall
        jal   space
        ceil.w.s $f2, $f12
        mfc1  $a0, $f2
        li    $v0, 1
        syscall
        jal   space
        floor.w.s $f2, $f12
        mfc1  $a0, $f2
        li    $v0, 1
        syscall
        jal   newline
        addiu $s2, $s2, 1
        blt   $s2, 8, floop
        # infinity and NaN: 1e300 * 1e300, 0/0, sqrt(-1); compares with NaN are false
        l.d   $f2, 16($s0)
        mul.d $f12, $f2, $f2
        li    $v0, 3
        syscall
        jal   space
        sub.d $f4, $f12, $f12
        mov.d $f12, $f4
        li    $v0, 3
        syscall
        jal   space
        neg.d $f12, $f12
        li    $v0, 3
        syscall
        jal   space
        l.s   $f1, 16($s1)
        sqrt.s $f12, $f1
        li    $v0, 2
        syscall
        jal   space
        c.eq.d $f4, $f4
        bc1t  bad
        c.le.d 2, $f2, $f2
        bc1f  2, bad
        cvt.s.d $f12, $f2
        li    $v0, 2
        syscall
        jal   space
        cvt.d.s $f12, $f1
        li    $v0, 3
        syscall
        jal   space
        li    $t0, -7
        mtc1  $t0, $f6
        cvt.d.w $f12, $f6
        li    $v0, 3
        syscall
        jal   space
        cvt.s.w $f12, $f6
        abs.s $f12, $f12
        li    $v0, 2
        syscall
        jal   newline
        li    $v0, 10
        syscall
bad:    li    $v0, 1
        li    $a0, -999
        syscall
        li    $v0, 10
        syscall
space:  li    $v0, 4
        la    $a0, sp
        syscall
        jr    $ra
newline: li   $v0, 4
        la    $a0, nl
        syscall
        jr    $ra
