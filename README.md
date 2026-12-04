![Haunted Pipeline: A visual MIPS simulator. See the wait. Keep the right answer.](docs/banner.png)

# Haunted Pipeline

**See the wait. Keep the right answer.**

Haunted Pipeline is a browser-based MIPS simulator for students learning computer organization. It turns wasted pipeline cycles into little ghosts, with explanations that name the instructions and register involved. Move a line or turn on forwarding to see how the timing changes.

Built for **Kiroween 2026 · Resurrection**, it reimagines the MARS/SPIM-style teaching tool as a browser app. Everything runs on your device, with no account or backend, and works offline after the first load.

[Quick start](#quick-start) · [User guide](docs/guide.md) · [Kiro development record](docs/kiro-story.md) · [Verification](#verification-summary)

## A faster program still needs the right answer

The first example takes **12 ticks**. One instruction waits for a value that is not ready. Move an independent line into that gap: **11 ticks, no ghost, same answer**.

Then try the three small rooms. They introduce an important trap: moving code can remove the wait while changing the result. Each move runs the real simulator and checks the registers, memory and output.

| State | What it means |
|---|---|
| **Haunted** | The answer is right, but ticks are wasted. |
| **Possessed** | The answer changed, even if the ghost disappeared. |
| **Clear** | The answer is right and no tick is wasted. |

![Room 3: no ghost remains, but the answer changed from 24 to 0](docs/screenshots/v10b-room3-possessed-en-1280.png)

## Quick start

Requires **Node.js 22 or later** for local development.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite, then:

1. Press **Run** on the start page. Read which line is waiting and why.
2. Press **Move line 5 up**. Compare the ticks and check that the answer stays the same. **Put it back** reverses the move.
3. Try the rooms, or choose **Open the full simulator** to work with your own program. Press **Run** again in the full simulator.

**Take the tour** explains the main panels. The [user guide](docs/guide.md) covers keyboard shortcuts, file input, recording mode and advanced settings.

## What you can explore

- **Pipeline hazards you can explain.** A five-stage timeline shows IF, ID, EX, MEM and WB. Select a ghost to highlight its source lines, then compare forwarding settings or reorder instructions.
- **Replay a cycle.** Move through execution with time-travel controls and inspect the stage summary, registers, memory and output at that moment.
- **Go beyond the first lesson.** Explore branch prediction, floating point and a data-cache overlay; solve exorcism challenges; or grade assignment packs with teacher mode. The CLI and MCP server use the same engine as the app.

The interface supports seven languages. Non-English translations are AI-generated and have not been reviewed by native speakers. The simulator follows documented teaching conventions, including single-cycle arithmetic and cache misses that do not add pipeline cycles. See [limitations and conventions](docs/guide.md#limitations) before using its timing as a hardware reference.

## Kiro evidence

Kiro was used to develop the application, specs, steering, hooks and tests. The repository contains **10 specs, five steering files, three save hooks and a custom reviewer**, plus an MCP server and Kiro Power.

One concrete example: an outside review found that a suggested move saved a tick but changed the answer. A regression test captured it, and the implementation was changed to check registers, memory and output before offering a fix.

The [development record](docs/kiro-story.md) links requirements, mistakes, fixes and commits. The [project record](docs/project-record.md) describes the specs, hooks and later configuration updates in more detail.

## Verification summary

Results are tied to the commits and dates below. Detailed logs record the scope of each run.

| Check | Recorded result | Commit / date |
|---|---|---|
| Unit and property tests | **1,134 passed** across 86 files | `481e114` · 3 Dec 2026 |
| End-to-end tests | **166/166 passed** on Linux Chromium | `33b48a6` · 3 Dec 2026 |
| MARS 4.5 differential | **59/59 programs matched** | `bb9c143` · 2 Dec 2026 |

The room tests cover **1,560 line orders**. Automated accessibility checks are included; manual screen-reader, real-phone, Safari and Firefox checks remain outstanding. Older mutation scores and the larger MARS run have not been repeated after the fixtures changed.

See the [acceptance log](docs/acceptance.md), [MARS comparison](docs/mars-differential.md) and [full verification scope](docs/project-record.md#verification-summary) for evidence and limitations.

To check a local change:

```sh
npm test
npm run build
```

Full browser tests use `npm run e2e`. The [developer commands](docs/guide.md#test-and-build) also cover MARS, mutation testing and deployment.

## Documentation

| Looking for… | Read |
|---|---|
| Browser controls, advanced features, CLI and MCP | [User and technical guide](docs/guide.md) |
| Supported instructions and pipeline rules | [MIPS subset](.kiro/steering/mips-subset.md) |
| Assignment packs and grading | [Teacher mode](docs/teacher-mode.md) |
| How Kiro was used | [Development record](docs/kiro-story.md) |
| Detailed verification and provenance | [Project record](docs/project-record.md) |

## Pre-existing code and outside help

The project concept, design direction and final decisions are mine. Other AI tools assisted with planning, review, Linux validation, documentation and video preparation. ChatGPT generated the cover artwork; Gemini generated the demo narration.

The [full disclosure](docs/project-record.md#pre-existing-code-and-outside-help) identifies early files drafted outside Kiro, later rewrites and the history cleanup before publication. Open-source dependency notices are preserved in [the MCP license file](mcp/THIRD_PARTY_LICENSES.txt) and its copy in `power/mcp/`.

## License

[MIT](LICENSE).
