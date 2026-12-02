main:   li    $t0, 5
        sw    $t0, 0($sp)
        lw    $t1, 0($sp)
        add   $t2, $t1, $t1
        li    $t3, 7
        li    $v0, 10
        syscall
