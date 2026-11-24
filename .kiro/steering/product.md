---
inclusion: always
---
# Product: Haunted Pipeline

Haunted Pipeline resurrects the MARS/SPIM era of MIPS teaching tools as a zero-install, browser-only simulator.
MARS 4.5 (2014) is the last official release and the project is no longer maintained; SPIM/QtSpim still needs a desktop install.

## Who it is for
Undergraduates in a computer-organization course who write small MIPS programs (loops, arrays, strings, bubble sort)
and must understand the classic 5-stage pipeline (IF, ID, EX, MEM, WB) and its hazards.

## Core promise
Paste the program you wrote for class, press Run, and *see* why the pipeline stalls.
Every hazard appears as a ghost on the pipeline timeline, with one plain-English sentence naming the two source lines
and the register involved. Turning on forwarding or reordering code "exorcises" the ghost and the cycle count drops.

## Hackathon context (Kiroween 2026)
- Category: Resurrection. Also entering Best Student Project.
- Judged on impact, use of Kiro, design, innovation, and the demo video (equal weight).
- Must be newly built during the submission period; all Kiro artifacts in `/.kiro` are committed.

## Non-goals
No accounts, no backend, no paid AI APIs, no analytics. Everything runs client-side and works offline once loaded.

## Tone
Spooky but readable: Halloween theme (dark background, pumpkin-orange accents, small ghost sprites) must never
reduce contrast or hide information. Accessibility (WCAG AA contrast, keyboard operable) beats decoration.
