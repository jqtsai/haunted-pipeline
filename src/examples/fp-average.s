# Average of an array of doubles (floating point, coprocessor 1).
# Loads each value with l.d, adds with add.d, divides by the count (cvt.d.w turns the integer count
# into a double) and prints the result with syscall 3. Expected output: 2.875
        .data
        .align 3
vals:   .double 1.5, 2.25, 4.0, 3.75
n:      .word 4
        .text
main:   la    $t0, vals
        lw    $t1, n
        move  $t2, $zero          # i
        mtc1  $zero, $f0          # sum = 0.0 (two zero words)
        mtc1  $zero, $f1
loop:   l.d   $f2, 0($t0)
        add.d $f0, $f0, $f2       # waits for the load: a load-use ghost on $f2
        addiu $t0, $t0, 8
        addiu $t2, $t2, 1
        bne   $t2, $t1, loop
        mtc1  $t1, $f4
        cvt.d.w $f4, $f4
        div.d $f12, $f0, $f4
        li    $v0, 3
        syscall
        li    $v0, 10
        syscall
