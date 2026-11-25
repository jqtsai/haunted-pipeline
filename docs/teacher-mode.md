# Teacher mode
Grade a folder of MIPS submissions against an assignment, from a terminal or in CI. It uses the same engine as the web app.
```sh
node bin/haunted-pipeline.mjs grade <pack-folder> <submissions-dir> [--json | --md] [--out report-file]
```
- Every `.s` and `.asm` file directly in `<submissions-dir>` (not in subfolders) is graded, in name order, against every case.
- The report goes to standard output: plain text by default, `--json` for a JSON document, `--md` for Markdown (tables, good for a CI summary). `--out` also writes it to a file.
- **Exit code 0**: every case of every submission passed. **1**: at least one case failed. **2**: the pack, the folder or an option is wrong; one message names the problem and, for `assignment.json`, its place in the JSON (for example `cases[2].expected must be a string`).

## The pack: `assignment.json`
```json
{
  "title": "Homework 1: sum of n integers",
  "forwarding": true,
  "branch": "ID",
  "cycleLimit": 400,
  "cases": [
    { "name": "three numbers", "input": ["3", "4", "-5", "10"], "expected": "9\n", "cycleLimit": 100 },
    { "name": "no numbers", "input": ["0"], "expected": "0\n" }
  ]
}
```
| Field | Meaning |
|---|---|
| `title` | Shown at the top of the report. Required. |
| `cases` | A non-empty array. Each case has a unique `name`, the `expected` console output, optional `input` and an optional `cycleLimit`. |
| `input` | The input lines, one per read syscall (5, 6, 7, 8, 12), as MARS reads them: an array of strings or numbers, or one string with one line per value. |
| `cycleLimit` | Optional, per case or for the whole pack (the case's value wins). The cycle count uses the pack's `forwarding` (default `true`) and `branch` (`"ID"` default, or `"MEM"`). |
A case passes when the program exits normally, its output equals `expected` and the cycle count is within the limit. Output is compared after turning `\r\n` into `\n`, removing spaces and tabs at the end of each line and removing blank lines at the end; everything else counts, including spaces inside a line. A failing case says why: an assembly error with line and column, a runtime error, missing input, the step limit, the first differing line of the output, or the cycle count over the limit.

## Example
`docs/examples/sum-pack/` is a pack and `docs/examples/submissions/` has four submissions: `alice.s` passes, `bob.s` reads one number too few, `carol.asm` is correct but over the cycle limit of the first case, `dave.s` does not assemble.
```sh
node bin/haunted-pipeline.mjs grade docs/examples/sum-pack docs/examples/submissions --md
```

## Autograding on GitHub
`docs/autograde-workflow.yml` is a GitHub Actions template. Copy it to `.github/workflows/autograde.yml` in a repository that has `pack/assignment.json` and `submissions/`, set `HP_REPO` and pin `HP_REF` to a reviewed tag or commit. It writes the Markdown report to the run summary and keeps it as an artifact. The CLI needs only Node.js.
