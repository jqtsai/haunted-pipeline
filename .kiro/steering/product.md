---
inclusion: always
---
# Product: Haunted Pipeline

Haunted Pipeline brings back the MARS/SPIM style of MIPS teaching tool as a simulator that runs in the browser with nothing to install.
The last official MARS release, 4.5 (2014), is no longer maintained, and SPIM/QtSpim has to be installed on the desktop.

## Audience
Undergraduates in a computer-organization course. They write small MIPS programs (loops, arrays, strings, bubble sort)
and have to understand the classic 5-stage pipeline (IF, ID, EX, MEM, WB) and the hazards it causes.

## Core promise
A student pastes the program written for class, presses Run, and *sees* why the pipeline stalls.
Each hazard is drawn as a ghost on the pipeline timeline, with one plain-English sentence that names the two source lines
and the register involved. Turning forwarding on, or reordering the code, "exorcises" the ghost and the cycle count drops.

## Hackathon context (Kiroween 2026)
- Category: Resurrection. The project also enters Best Student Project.
- Judging criteria: impact, use of Kiro, design, innovation and the demo video, weighted equally.
- The work must be built during the submission period, and every Kiro artifact in `/.kiro` is committed.

## Non-goals
There are no accounts, no backend, no paid AI APIs and no analytics. Everything runs client-side and keeps working offline once loaded.

## Tone
Spooky but readable. The Halloween theme (dark background, pumpkin-orange accents, small ghost sprites) must never
lower contrast or hide information. Accessibility (WCAG AA contrast, keyboard operation) takes priority over decoration.
