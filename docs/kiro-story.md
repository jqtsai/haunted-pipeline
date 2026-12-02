# How Kiro was used: the record

Material for the "How Kiro was used" write-up. Every entry comes from the git history or from `docs/acceptance.md`
and `docs/mars-differential.md`, and names the commit that holds the evidence. Dates are commit dates (2026).
Nothing here is reconstructed from memory.

The project was built from six Kiro specs (`.kiro/specs/`), five steering files, three save hooks and one custom agent.
Each top-level spec task is one commit (94 commits from `1853332` on 24 November to `39e6f69` on 27 November).

## Where Kiro changed the outcome

### 25 November: axe found ghost buttons with the wrong accessible name (`da92c66`, recorded in `7c3b7de`)
The Playwright + axe suite added in v3 reported `label-content-name-mismatch` on every ghost button: the accessible
name did not start with the visible "stall"/"flush". The MVP's structural accessibility audit had not caught it.

### 25 November: the offline e2e test found the Vary bug (`9e9a4c4`)
An e2e test loads the site, cuts the network, reloads and runs loop-sum. It found that the offline page had no
JavaScript: cache lookups for module scripts missed because of the `Vary` header. The service worker now matches
with `ignoreVary`.

### 25 November: the MARS source in the jar corrected the steering file (`229414e`)
The v4 steering update (`9ac89bc`) said `cvt.w` rounds to nearest even and that `cvt.w` out of range gives
0x7fffffff. While building floating point, the Java source shipped inside the MARS 4.5 jar was read. It showed
that `cvt.w` is a Java `(int)` cast (toward zero, NaN gives 0), that `abs`/`neg` are sign-bit operations, and that only
`add.s` reports an infinite result as overflow. `mips-subset.md` was corrected in the same commit.

### 25 November: a JVM comparison found 41 wrong number texts (`229414e`, recorded in `b1462c5`)
A one-off script compared our `Double.toString`/`Float.toString` text with a real JVM on 20,000 doubles and 20,000
floats. It found 41 mismatches, all exact decimal ties where Java keeps the even digit and JavaScript `toPrecision`
rounds away from zero. Fixed with an exact BigInt tie test (`javaFormat.ts`); 0 mismatches after.

### 25 November: the MARS differential test proved the steering file wrong (`e2d9031`)
`npm run mars-diff` runs the same programs in MARS 4.5 and here and compares output, exit status and registers.
The first default run (47 programs) matched. A larger run of 272 programs found 10 differences. The steering file's
pseudo-instruction rules were the cause: `blt/bgt/ble/bge` with an immediate, 3-operand `div`/`rem` (MARS adds a zero
check and a `break`, so later addresses moved), and `l.d/s.d/l.s/s.s` with an offset did not match
MARS's `PseudoOps.txt`; `b` is `bgez $zero` in MARS. The steering text was replaced with the MARS expansions in the same
commit. After the fixes: 626 of 626 programs identical, and `--self-test` detects every corrupted case.

### 25 November: property V4-13 found a rule wrong since the MVP (`e2d9031`)
The data-layout property failed on its first run with the counterexample `.space 1`, `.align 0`, `.align 1`,
`.word 0`. `.align 0` had turned automatic alignment off for one directive only; MARS keeps it off until the next
`.data`. Confirmed with the MARS jar; fixed in `directives.ts` and in the steering file.

### 25 November: property V4-28 found an empty error path (`1b6ed3f`)
The assignment-pack property failed on its first run with the JSON value `{"": {}}`: an unknown field named `""`
gave an error with an empty path. Field names that are not plain identifiers are now quoted (`src/teacher/pack.ts`).

### 26 November: the pipeline-reviewer agent found the cache bug (`0e5600c`)
The custom agent `.kiro/agents/pipeline-reviewer.md` reviewed the v4 diff (`9f0d975..HEAD`) and reported 13 findings.
Finding 1: with write-through (no-write-allocate) a store miss does not fill the block, so a later load miss to that
block was wrongly called "compulsory". The existing property V4-20 only checked write-back. The new property V4-20b
fails on the old code with a 2-access counterexample and passes after the fix. The agent also found an untrue
conflict-miss sentence ("the cache had room elsewhere"), the steering's incomplete syscall read list, and two ghost
sentences that named a branch the student never wrote (the `div` zero check).

### 26 November: the same review exposed jumps contradicting the steering (`0e5600c`, fixed in `8d7dc1f`)
Finding 3: since v2 (`c834e38`) the "branch decided in MEM" setting also made `j`/`jal`/`jr` flush 3 instructions,
while the steering says jumps are resolved in ID with 1 flush. The owner decided to follow the steering. New property
V4-33 fails on the old scheduler and passes now.

### 26 November: mutation testing showed untested code paths (`7941ada`)
Stryker on `src/core` (4,715 mutants) scored 78.99%. Surviving mutants showed, for example, that the exact-tie branch
of the Java number formatter could be disabled with no test failing, and that several opcodes could be removed or
swapped unnoticed. New tests (a 78-check semantics table, a 120-value JVM tie fixture) raised the score to 85.96%.
In v5 (`390bf08`) the same process raised `lexer.ts` from 76.37% to 88.76% and `coach.ts` from 67.96% to 80.66%.
These scores were measured before three test fixtures were replaced on 30 November 2026 and have not been recomputed.

### 27 November: per-language e2e found layout overflow (`9983fab`, `359a7d4`, `c98cb85`)
At 375 px, Spanish (the predictor select) and Vietnamese (the examples select) made the page 15 to 21 px too wide.
Fixed with `max-width` and wrapping; no font size was reduced.

### 27 November: two visual directions made the redesign a real choice (`7d1f28a`, implemented from `ea05024`)
Kiro rendered the same completed Loop sum state in two deliberately different directions before changing the app:
Field Notes, a warm teaching handout, and Night Shift, a dark lab instrument. There was no third compromise option.
The owner chose Field Notes. The implementation then used paper, ink and one brick-red annotation color, made the
pipeline diagram dominant, and reduced measured first-screen prose from 129 to 59 words. The four decision images
and their rationales remain in `docs/design/`; final product images are in `docs/screenshots/`.

### 27 November: the v6 e2e check found the first ghost below the fold (`39e6f69`)
The first version of the check found the first ghost cell 830 px down at 1280 x 720. The scroll after Run now brings
it into view while keeping the result card visible.

## Where Kiro got something wrong, and how it was caught

### 24 November, present since the MVP: the 4,080 px wide page (found in v2, `add5049`; fixed in `16070bc`)
A headless Chrome check at the v2 checkpoint found that after Run the page was 4,080 px wide, because hidden text
inside the timeline table escaped `.timeline-wrap`, which was not a positioned container. The MVP's own checks had
passed with this bug.

### 24 November, v2: jumps in MEM mode (`c834e38`, caught in `0e5600c`, fixed in `8d7dc1f`)
The v2 scheduler charged jumps the MEM penalty, although the comment quoting the steering rule ("j/jal/jr: resolved
in ID, 1 flushed instruction") sat a few lines above the code. Caught by the pipeline-reviewer agent (see above).

### 25 November: the steering file's FP and pseudo-instruction rules (`9ac89bc`, caught in `229414e` and `e2d9031`)
The v4 steering update stated `cvt.w` rounding and pseudo-instruction expansions that MARS does not use. Caught by
reading the MARS source and by the differential test (see above).

### 26 November: the custom agent's first permissions block (`0e5600c`)
Kiro's built-in custom-agent-creator wrote a `permissions` block in a guessed `tool`/`allow`/`deny` shape. It was
replaced by hand with the documented `capability`/`match`/`effect` rules before the review ran.

### 26 November: save hooks that overloaded the owner's laptop (`d717e4f`, `d3247b1`)
The v3 hooks ran the full `npm test` on every save under `src/` or `tests/` and the full `npm run e2e` on every save
under `tests/e2e/`. Saving several files in a row stacked the runs. The hooks now run only related tests
(`vitest run --changed`) and changed specs with one worker, and `tech.md` says heavy runs belong on GitHub.
In the same period, Stryker with 7 workers made the machine stop answering shell commands; it runs with 4 (`7941ada`).

### 27 November: a mutation "after" number measured before the tests arrived (`390bf08`)
A first "after" run for `coach.ts` on the Codespace started before the new test file had been pulled (252 tests in
both runs) and gave 68.23% against 67.96%. The acceptance record keeps that pair as run-to-run noise and reports the
80.66% run, which ran 290 tests at `c638d2b`.
Measured before the fixtures were replaced on 30 November 2026; not recomputed.

### v7 design round: 54 hook runs flooded the context
In one round the save hooks ran 54 times, and each run printed its full progress output into the agent's context.
The hooks now run `npx vitest run --changed --reporter=dot --silent 2>&1 | tail -n 15` and
`npx playwright test --only-changed --workers=1 --reporter=line 2>&1 | tail -n 15`, so a save adds at most 15 lines
(the dot or line reporter plus `tail`) and a failure still shows its last lines.
## Contradiction in the records, resolved
- The v3 entry (`a0191ef`) said the Traditional Chinese wording "was written by the assistant". The v5 README table
  and acceptance entry (`63ca420`) said it "was written by the project author in v3". On 27 November the owner
  confirmed the first is true: the Traditional Chinese text was written by Kiro and has not been reviewed by a native
  speaker. The README, `docs/i18n/zh-TW.md`, `docs/acceptance.md` and the glossary test now say so.
## v10 rooms: a check from outside found a wrong offer (2026-12-02)
- An outside check of the start view found that `planFix` checked only that a swap saved ticks and ran the same number of instructions, not that the answer stayed the same. For `TRAP` in `tests/ui/start/planfix.test.ts` (room 3 without its `li $t4, 9` line, 7 lines) it offered "Move line 5 up": swapping lines 4 and 5 cuts the run from 12 to 11 ticks but leaves `$t3` at 0 instead of 24.
- A failing test was written first (`tests/ui/start/planfix.test.ts`), then `planFix` was changed to offer a move only when registers, memory and console stay the same.
- Commit: not committed yet.
## Bundle license notices (2026-12-02)
- An outside check found that `scripts/build-tools.mjs` bundled npm packages into `mcp/server.mjs` (and its copy `power/mcp/server.mjs`) with `legalComments: 'none'` and no license file, so the committed bundle carried MIT, ISC and BSD-3-Clause code without the notices those licenses require.
- The build now reads esbuild's metafile, lists the npm packages each bundle contains and writes `THIRD_PARTY_LICENSES.txt` next to it (name, version, license id and the full license file of each package, sorted by name). The build stops with an error if a bundled package has no license file. The CLI bundle contains no npm package and gets no file. `power/mcp/THIRD_PARTY_LICENSES.txt` is a byte-identical copy, and the MCP bundle's banner has one new comment line pointing to the file.
- `tests/tools/fresh.test.ts` now also fails when a license file is missing or stale, and checks that the packages named in `mcp/THIRD_PARTY_LICENSES.txt` are exactly the ones esbuild bundles.
- The same round rewrote the steering files `product.md`, `tech.md`, `structure.md` and `mips-subset.md` without changing any rule, replaced `LICENSE` with the standard MIT text, removed two duplicated lines from `.gitignore`, and rewrote the README section "Pre-existing code and outside help".
