# Design: Haunted Pipeline v2

Builds on `../haunted-pipeline-mvp/design.md`. Only changes and additions are described. Module placement follows `structure.md`: no new top-level folders.

## 1. Module map

| Requirement | Core (pure, no DOM) | UI / data |
|---|---|---|
| R2 grouping | none | `src/ui/hazardGroups.ts` (pure), `hazardList.ts` |
| R3 floating point | `src/core/assembler/fp.ts`, `parser.ts` | none |
| R4 forwarding paths | `pipeline/types.ts`, `pipeline/timing.ts` | `timeline.ts` |
| R5 coach | `pipeline/coach.ts` | `hazardList.ts`, `app.ts` |
| R6 branch setting | `pipeline/types.ts`, `timing.ts`, `hazards.ts` | `totals.ts` (switch), `app.ts` |
| R7 challenges | none | `src/examples/challenges.ts` (data), `src/ui/challengeCheck.ts` (pure), `src/ui/challenges.ts`, `src/ui/progress.ts` |
| R8 share | none | `src/ui/share.ts` |
| R9 SVG export | none | `src/ui/timelineSvg.ts` (pure string builder) |
| R10 polish | none | `theme.css`, `index.html`, `timeline.ts`, `tokens.ts` |

Tests mirror `src/` under `tests/`.

## 2. Floating point (R3)
`fp.ts` exports `fpTokenColumn(tokens): number | null`. A line is FP if any `ident` token (the mnemonic position or operand) matches `FP_MNEMONIC` or any `register` token matches `/^\$f(?:[0-9]|[12][0-9]|3[01])$/i`. `$fp` does not match. `FP_MNEMONIC` is an explicit set (`lwc1`, `swc1`, `ldc1`, `sdc1`, `mtc1`, `mfc1`, `mthc1`, `mfhc1`, `bc1t`, `bc1f`, `movf`, `movt`...) plus the pattern `/\.(s|d)$/` for the mnemonic position (`l.d`, `add.d`, `c.eq.s`, `cvt.s.w`), and `/^cvt\./`, `/^(l|s)\.(s|d)$/`. In `parseLine`, after lexing and before any other check, the FP test runs on the mnemonic token (after labels) and on register tokens; a hit throws a `LineError` at that token with the fixed message. This gives one error per line and suppresses "Unknown register".

## 3. Forwarding paths (R4) and branch setting (R6)
`PipelineConfig.branchResolution: 'ID' | 'MEM'`.

`schedule()` changes:
- `stage = config.branchResolution === 'MEM' ? 'EX' : e.readStage`. All `readyCycle` calls and the hazard kind use `stage`. In MEM mode branch and `jr` act as EX readers.
- Flush penalty `p = 1` (ID) or `3` (MEM). For a taken transfer `i-1`: `base[i] = id[i-1] + 1 + p`, `flushCycles += p`. Cells: flush cells at cycles `id[i-1] .. id[i-1]+p-1`, then IF cells from `id[i-1]+p` to `base[i]-1`. `controlHazard` gets `cyclesLost = p`. Totals formula is unchanged: `N + 4 + stalls + flushes`.
- Forwarding record. For each read register `r` of entry `i` with last writer `p`, if forwarding is on and the value is not yet in the register file, that is `id[i] < id[p] + 3`, the consumer reads in cycle `rc = stage==='EX' ? id[i]+1 : id[i]`. If `rc === id[p]+2` the path is `EX/MEM -> EX` (or `EX/MEM -> ID`); if `rc === id[p]+3` it is `MEM/WB -> EX`. The record is `{register, producerSeq, path, cycle: rc}` and is stored in `RowTiming.forwards` (empty array when none). With forwarding off the array is always empty.

Why `id[i] < id[p]+3` means forwarding was needed: without forwarding the earliest ID of a consumer is `id[p]+3` (read in the second half of WB's cycle), so any earlier read relies on a pipeline register.

## 4. Grouping (R2)
```ts
interface HazardGroup { key: string; first: Hazard; indices: number[] }
groupHazards(hazards: readonly Hazard[]): HazardGroup[]
```
Key = `kind|producerLine|consumerLine|register|cyclesLost`. Groups appear in order of first occurrence; `indices` are ascending. The list renders one `<li>` per group: the selection button (sentence plus "x9" when count > 1), and, when count > 1, previous/next buttons named "Previous ghost, 3 of 9". Selecting instance `k` calls the existing `selectHazard(indices[k])`, which sets the page. The list covers the whole run, not just the current page, because navigation crosses pages. Totals and timeline are untouched.

## 5. Exorcism coach (R5)
```ts
interface Suggestion { moveLine: number; afterLine: number; beforeLine: number; savedCycles: number }
suggestExorcism(program, trace, hazards /* one group, load-use */, config): Suggestion | null
```
Static analysis on `program.text` with `staticAccess(instr) -> {reads, writes, mem: 'load'|'store'|null, barrier}`. A cross-check property compares `staticAccess` with `trace` entries from execution for generated programs (so it cannot drift from `execute.ts`).

Algorithm per group, using the first occurrence `(k, k+1)` of the trace (producerSeq, consumerSeq) with static indices `L` and `U = L+1`:
1. `L` must be the last instruction of its source line, and `U` must be at `pc(L)+4`.
2. Labels: no instruction in `U..X` has a label address (`program.labels` values).
3. For `X = U+1, U+2, ...` (at most 16): stop at the first barrier (branch, jump, `jr`, `syscall`) or label. Otherwise `X` qualifies if its line holds one instruction, it does not read `L`'s destination, it has no register or memory conflict with any instruction in `U..X-1`, and source lines strictly between `L`'s line and `X`'s line are instruction lines, blank or comments.
4. Confirm on the trace: the dynamic entries after `k+1` follow the same pcs up to `X`. Build the window `[k-3, k+(X-U)+4]`, build the reordered window (move `X` right after `L`), call `schedule` on both with `config`, and accept the first `X` whose saving is at least 1. Window schedules are cold-start, which is exact for distances of 3 or more.
5. The result is checked for every occurrence in the group (cap 50): the sum must be at least 1 and no occurrence may get slower.

Hint text: `Move line 7 (addi $a0, $a0, 4) up between line 5 and line 6: it does not depend on either, so the load-use stall goes away.` The coach only returns data. The UI shows the sentence. Exceptions: reordering changes which runtime error happens first, so equivalence is for runs that end without a runtime error. The property test uses safe generated programs.

## 6. Challenges (R7)
`challenges.ts`: `{id, title, goal, source, reference, expectedOutput, targetCycles}`. `challengeCheck.ts`:
```ts
evaluateChallenge(level, source): { status: 'pass'|'slow'|'wrong-output'|'asm-error'|'run-error', cycles, output, message }
```
It assembles, runs with `Machine` (100,000-step limit), and calls `simulatePipeline(trace, {forwarding:true, branchResolution:'ID'})`. `progress.ts` wraps a `Storage`-like object (injected; default `localStorage` inside try/catch) under key `haunted-pipeline.challenges.v1` with `{done: string[], best: Record<string, number>}`. Parsing is defensive: unknown ids and bad types are ignored.

Levels (targets are set from the reference solution and verified by test):
1. Load-use: an independent instruction waits after the use; move it up.
2. Branch data: the loop counter is decremented right before its branch.
3. Loop: array sum where the load result is used immediately, every iteration.
4. Two loads and two uses back to back: interleave.
5. Mixed: array copy loop with load-use and a branch on a fresh counter.

## 7. Share link (R8)
`share.ts` exports `encodeShare(text): Promise<string>`, `decodeShare(payload): Promise<string>`, `shareUrl(base, payload)`, `readHash(hash)`. Payload = 1 format char + base64url of the deflated bytes. `a` = UTF-8 bytes (used when the string is well formed), `b` = UTF-16LE bytes (used when it has a lone surrogate, so any JS string round-trips). Decompression reads the stream in chunks and aborts above 1 MiB. Hash format `#code=<payload>`. In `main.ts`, a valid hash replaces the default example before mounting.

## 8. SVG export (R9)
`timelineSvg({rows, trace, labels, hazards, page...}): string`. Layout: label column of 260 px, cells 54 x 26 px, header row of cycle numbers. Text is XML-escaped. Colors come from `TOKENS`. A `<title>` and `<desc>` describe the chart. The UI downloads it via a `Blob` and a temporary `<a download>`. File name: `haunted-pipeline-timeline-page-N.svg`.

## 9. Visual polish (R10)
- CSS only for motion: `@keyframes ghost-arrive` (200 to 400 ms fade and rise) on ghosts that were not on the previous render (tracked by `consumerSeq:atCycle` keys), `@keyframes ghost-float` (slow 2 px bob) on settled ghosts, and `@keyframes ghost-fade` on a `.ghost-exorcised` sprite added to the row label of a row that lost its ghost after a setting change. Every animation sits in `@media (prefers-reduced-motion: no-preference)`; under reduce the exorcised sprite is hidden and ghosts stay still.
- Header: inline SVG in `index.html` (moon, small house, bat) with `aria-hidden="true"` and `focusable="false"`, using existing token colors.
- 375 px: panels stack (existing 960 px rule), header wraps, timeline and tables scroll inside their own container, controls wrap. Checked with a headless Chrome screenshot at 375 px.
- New text uses existing token pairs; any new token goes into `TEXT_PAIRS`/`NON_TEXT_PAIRS`.

## 10. Correctness properties added
| ID | Property | Test file |
|---|---|---|
| V1 | sum of group counts = hazard count; each index in one group; order by first occurrence | `tests/ui/hazardGroups.property.test.ts` |
| V2 | any line with FP mnemonic/register gives exactly one FP error, never throws; `$fp` is not FP | `tests/core/assembler/fp.property.test.ts` |
| V3 | forward records only with forwarding on; path matches cycle gap; forwarded dependency would stall with forwarding off | `tests/core/pipeline/forwarding.property.test.ts` |
| V4 | `staticAccess` equals executed reads/writes | `tests/core/pipeline/coach.property.test.ts` |
| V5 | applying a suggestion keeps final state and saves at least 1 cycle | same |
| V6 | totals formula, on <= off, stall bounds, hazard records, invariant for `ID` and `MEM`; MEM flush is 3 | existing pipeline property tests, parametrized over both settings |
| V7 | share round trip for strings up to 200 KB, including lone surrogates | `tests/ui/share.property.test.ts` |
| V8 | SVG output is well-formed XML for generated programs | `tests/ui/timelineSvg.property.test.ts` |
| V9 | each challenge fails at start and passes with its reference | `tests/examples/challenges.test.ts` |

## 11. Decisions
1. **Coach uses the trace.** A purely static check cannot know about syscall services or the context after a taken branch. The window check on the real trace is exact for the checked occurrence and cheap.
2. **List covers the whole run.** Grouping makes the list short, and navigation needs all instances.
3. **MEM mode treats branches as EX readers.** That matches "no branch-data stalls beyond normal EX forwarding" and keeps one forwarding rule.
4. **Challenges ignore toolbar settings** so a pass means the same thing everywhere.
5. **Share format byte** keeps old links decodable if the encoding changes later.
