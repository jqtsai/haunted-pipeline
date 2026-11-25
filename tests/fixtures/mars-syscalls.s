# MARS compatibility fixture: .eqv, .half, .ascii, syscalls 8, 9, 11, 12 and 17.
# Written for the differential test (docs/mars-differential.md). Input: a line of text, then one character.
        .eqv  BUFLEN 16
        .eqv  PRINT_STR li $v0, 4
        .data
        .align 2
buf:    .space BUFLEN
halves: .half 1, -2, 0x7fff
bytes:  .byte 'A', 66, -1
msg:    .ascii "len="
        .asciiz "?\n"
        .text
main:   la    $a0, buf
        li    $a1, BUFLEN
        li    $v0, 8          # read string
        syscall
        la    $a0, buf
        PRINT_STR
        syscall
        li    $v0, 12         # read char
        syscall
        move  $s0, $v0
        li    $v0, 11
        move  $a0, $s0
        syscall
        li    $v0, 11
        li    $a0, 10
        syscall
        la    $t0, halves
        lbu   $t1, 0($t0)
        lb    $t2, 2($t0)
        la    $t4, bytes
        lb    $t3, 2($t4)
        li    $v0, 9          # sbrk
        li    $a0, 6
        syscall
        move  $s1, $v0
        li    $v0, 9
        li    $a0, 1
        syscall
        move  $s2, $v0
        sw    $s0, 0($s1)
        lw    $s3, 0($s1)
        la    $a0, msg
        PRINT_STR
        syscall
        li    $v0, 1
        sub   $a0, $s2, $s1
        syscall
        li    $v0, 17         # exit with $a0 = 5 (the process exit code in MARS)
        li    $a0, 5
        syscall
