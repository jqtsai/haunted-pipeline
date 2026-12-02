# shell-sort.s: Shell sort with the gap sequence n/2, n/4, ..., 1.
# Input: a count n (0 to 40), then n integers (syscall 5). Prints the integers in
# ascending order, each followed by a space. A count outside 0..40 prints nothing.
        .data
        .align 2
count:  .word 0
arr:    .space 160

        .text
main:   li    $v0, 5
        syscall
        sw    $v0, count
        lw    $s0, count          # n
        beqz  $s0, finish
        bltz  $s0, finish
        bgt   $s0, 40, finish
        li    $t0, 0
read:   li    $v0, 5
        syscall
        sll   $t1, $t0, 2
        sw    $v0, arr($t1)
        addiu $t0, $t0, 1
        blt   $t0, $s0, read
        srl   $s2, $s0, 1         # gap
gaps:   beqz  $s2, show           # gap 0: sorted
        move  $s3, $s2            # i = gap
step:   bge   $s3, $s0, shrink
        sll   $t0, $s3, 2
        lw    $t1, arr($t0)       # key = a[i]
        move  $s4, $s3            # j = i
slide:  blt   $s4, $s2, drop      # no element gap places back
        subu  $t2, $s4, $s2       # j - gap
        sll   $t3, $t2, 2
        lw    $t4, arr($t3)
        ble   $t4, $t1, drop      # a[j-gap] <= key: stop
        sll   $t5, $s4, 2
        sw    $t4, arr($t5)       # a[j] = a[j-gap]
        move  $s4, $t2
        j     slide
drop:   sll   $t5, $s4, 2
        sw    $t1, arr($t5)       # a[j] = key
        addiu $s3, $s3, 1
        j     step
shrink: srl   $s2, $s2, 1
        j     gaps
show:   li    $t0, 0
again:  bge   $t0, $s0, finish
        sll   $t1, $t0, 2
        lw    $a0, arr($t1)
        li    $v0, 1
        syscall
        li    $a0, 32
        li    $v0, 11
        syscall
        addiu $t0, $t0, 1
        j     again
finish: li    $v0, 10
        syscall
