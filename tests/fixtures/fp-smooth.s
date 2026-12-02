# fp-smooth.s: 3-point weighted moving average over n doubles.
# Input: n (1 to 8), then n doubles. Output: the n-2 averages
#   y[i] = 0.25*x[i-1] + 0.5*x[i] + 0.25*x[i+1]   for i = 1 .. n-2,
# each followed by a space. Fewer than 3 values print nothing.
# The procedure smooth(x, y, n) is called with jal. Its inner loop walks the three
# weights and the three samples of one window; each l.d is followed at once by its use.
        .data
        .align 3
wts:    .double 0.25, 0.5, 0.25
        .align 3
xs:     .space 64
        .align 3
ys:     .space 64

        .text
main:   li    $v0, 5
        syscall
        move  $s0, $v0            # n
        blez  $s0, done
        slti  $t0, $s0, 9
        beqz  $t0, done           # more than 8 values: nothing to do
        li    $s2, 0              # k
read:   li    $v0, 7
        syscall                   # next double in $f0/$f1
        sll   $t1, $s2, 3
        la    $t2, xs
        addu  $t1, $t1, $t2
        s.d   $f0, 0($t1)
        addiu $s2, $s2, 1
        blt   $s2, $s0, read
        la    $a0, xs
        la    $a1, ys
        move  $a2, $s0
        jal   smooth
        li    $s2, 1              # i
        addiu $s3, $s0, -1        # stop before n-1
show:   slt   $t0, $s2, $s3
        beqz  $t0, done
        sll   $t1, $s2, 3
        la    $t2, ys
        addu  $t1, $t1, $t2
        l.d   $f12, 0($t1)
        li    $v0, 3
        syscall
        li    $a0, 32
        li    $v0, 11
        syscall
        addiu $s2, $s2, 1
        j     show
done:   li    $v0, 10
        syscall

# smooth($a0 = x, $a1 = y, $a2 = n): y[i] for 1 <= i <= n-2.
smooth: addiu $t0, $a2, -1        # i runs while i < n-1
        li    $t1, 1              # i
outer:  slt   $t2, $t1, $t0
        beqz  $t2, back
        mtc1  $zero, $f4          # acc = 0.0 (both words zero)
        mtc1  $zero, $f5
        la    $t3, wts            # &wts[0]
        addiu $t4, $t1, -1
        sll   $t4, $t4, 3
        addu  $t4, $t4, $a0       # &x[i-1]
        li    $t5, 0              # j
inner:  l.d   $f6, 0($t3)         # w[j]
        l.d   $f8, 0($t4)         # x[i-1+j]
        mul.d $f6, $f6, $f8       # uses $f8 right after its load
        add.d $f4, $f4, $f6
        addiu $t3, $t3, 8
        addiu $t4, $t4, 8
        addiu $t5, $t5, 1
        slti  $t6, $t5, 3
        bnez  $t6, inner
        sll   $t7, $t1, 3
        addu  $t7, $t7, $a1
        s.d   $f4, 0($t7)
        addiu $t1, $t1, 1
        j     outer
back:   jr    $ra
