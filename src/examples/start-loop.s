main:   li    $t0, 0
        li    $t1, 1
        li    $t2, 10
loop:   add   $t0, $t0, $t1
        addi  $t1, $t1, 1
        ble   $t1, $t2, loop
        li    $v0, 10
        syscall
