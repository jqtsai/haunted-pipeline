# Design: Haunted Pipeline v3
Builds on the v1 and v2 designs. Only changes and additions are described.
## 1. Module map
| Req | Pure / core | UI / tooling |
|---|---|---|
| R1 tour | `src/ui/tour/steps.ts` | `src/ui/tour/tour.ts`, `theme.css`, `index.html` |
| R2 a11y | none | `index.html`, `timeline.ts`, `theme.css`; `tests/e2e/*.spec.ts`, `playwright.config.ts`, workflow |
| R3 CLI | `src/cli/report.ts` (pure; imports only `src/core` and the pure grouping/sentence modules) | `bin/haunted-pipeline.mjs` (generated), `src/cli/main.ts` |
| R4 MCP | `src/cli/report.ts` | `src/mcp/server.ts` -> `mcp/server.mjs` |
| R5 | none | `.kiro/steering/accessibility.md`, `.kiro/hooks/e2e-on-save.json` |
| R6 files | `src/ui/files.ts` (`validateFile`) | `src/ui/fileButtons.ts`, `editor.ts` drop target |
| R7 PWA | `src/pwa/precache.ts` (pure list and path helpers) | `public/sw-template.js`, `vite` plugin in `vite.config.ts`, `src/ui/pwa.ts` |
| R8 i18n | `src/ui/i18n/` (`catalog.ts`, `en.ts`, `zhTW.ts`, `index.ts`) | all UI modules |
Shared logic that the CLI and MCP need (`hazardGroups.ts`, the ghost sentence in `ghostText.ts`) stays in `src/ui/` but is DOM-free. Moving them would break v2 imports for no gain; the bundler tools import them directly and a test checks they contain no `document` or `window` references.
## 2. Tour (R1)
`steps.ts` exports `TOUR_STEPS: {id, target (element id), captionKey, setup?: id}[]` and `nextIndex(i, n)`, `prevIndex(i)`. `tour.ts` creates a `div[role=dialog][aria-labelledby]` card fixed at the bottom of the viewport (max-width 56rem, 1.15rem text). The highlighted panel gets class `tour-highlight` (3 px outline in the accent colour plus an inner offset so it reads in forced-colors mode). Setup actions go through a small `TourHost` interface implemented by `app.ts` (`loadExample(id)`, `run()`, `setForwarding(bool)`, `selectFirstGhost()`, `restore()`), so `tour.ts` has no knowledge of the store. Because `run()` is asynchronous (chunked), the tour waits for the store to report `running === false` before enabling Next on the Run step. Scroll uses `scrollIntoView({block:'center', behavior: reduced ? 'auto' : 'smooth'})`.
## 3. Accessibility (R2)
- Audit with the new axe e2e tests, then fix what they find. Known candidates: timeline forwarding labels, region names, focus outlines on the tour.
- Equal-width cycle columns: `table-layout: fixed`, a `<colgroup>` with a first fixed column and cycle columns of `3.25rem`; the forwarding path is shown as a short glyph (`F1`, `F2`) with the full text in `title` and `aria-label`; no text can widen a cell (`overflow: hidden; text-overflow: clip`).
- 200% zoom: Playwright at viewport 640x720 CSS px (equivalent to 1280 px at 200%) asserts `document.documentElement.scrollWidth <= clientWidth`. Wide panels get `overflow-x: auto` and `min-width: 0` on grid children.
- e2e config: `playwright.config.ts`, project `chromium`, `webServer: npm run build && vite preview --port 4173 --strictPort`, base URL `http://localhost:4173/haunted-pipeline/`.
- Workflow: job `e2e` (checkout, setup-node, `npm ci`, `npx playwright install --with-deps chromium`, `npm run e2e`). `deploy.needs: [build, e2e]`.
## 4. CLI and MCP (R3, R4)
`report.ts` exports `analyse(source, opts): Report` where `Report = {ok, errors[], exit: 'exited'|'error'|'limit'|'input', console, instructions, totals: {forwardingOn, forwardingOff, selected}, groups: GroupReport[]}`. A `GroupReport` is `{kind, producerLine, consumerLine, register, count, cyclesLost, sentence, wouldForwardingFix}`. It runs `Machine` with the supplied input, runs `simulatePipeline` for the chosen setting, groups with `groupHazards` and formats with the English `ghostText`. `formatText(report)` renders the CLI text. `exitCode(report)` is 0 only for `exited`.
Bundling uses esbuild (a dev dependency; Vite already depends on it indirectly via rolldown, but an explicit dev dependency is cleaner) in `scripts/build-tools.mjs`, run by `npm run build:tools`, producing `bin/haunted-pipeline.mjs` (with a `#!/usr/bin/env node` banner) and `mcp/server.mjs` (SDK bundled, so no `node_modules` needed at run time). A test compares nothing about the bundle's bytes; it only runs it.
MCP: `McpServer` with `StdioServerTransport`, tools registered with zod schemas (`zod` ships with the SDK). The test uses the SDK `Client` and `StdioClientTransport` against `node mcp/server.mjs`.
`prebuild` is not changed: the tools are built by `npm run build:tools`, and a test fails if the committed bundles are older than `src/core` (hash of the sources compared with a hash written into a banner comment). This keeps the committed bundles honest.
## 5. Files (R6)
`validateFile` returns `{ok:true, text}` or `{ok:false, reason}`. Reading uses `File.text()`. Drop handling: `dragover` calls `preventDefault` and shows an outline; `drop` takes `dataTransfer.files[0]`. Download: Blob `text/plain;charset=utf-8`, anchor with `download`, `URL.revokeObjectURL` afterwards (no network).
## 6. PWA (R7)
`vite.config.ts` gains a plugin with `closeBundle`/`generateBundle` that emits `sw.js` from `public/sw-template.js` with `__PRECACHE__` replaced by the list of emitted files (all prefixed with `base`) and `__VERSION__` set to a content hash. `manifest.webmanifest` lives in `public/` with `start_url` and `scope` `/haunted-pipeline/`; `index.html` links it with `%BASE_URL%`. Icons are generated once by `scripts/make-icons.mjs` (pure Node zlib PNG writer) and committed. `src/pwa/precache.ts` holds `withBase(base, path)` and `validatePrecache(list, base, exists)` used by the test and by the plugin.
## 7. i18n (R8)
`catalog.ts` defines `type Lang = 'en' | 'zh-TW'`, `t(key, params?)`, `setLang`, `getLang`, `onLangChange`. Messages are strings with `{name}` placeholders; plural-sensitive messages use two keys (`.one`, `.other`) selected by a count helper (zh-TW uses the same text for both). Existing UI modules are changed to call `t()` at render time, so a language change calls `render()` again. Static HTML (headings, tagline, footer) gets `data-i18n` attributes that a `applyStatic()` function fills. Example titles and challenge text are moved to message keys keyed by id (`example.<id>.title`, `challenge.<id>.goal`...). Ghost sentences and coach hints are template messages with placeholders (`{producer}`, `{consumer}`, `{reg}`, `{cycles}`); `ghostText` and `coach` format through `t`. The core coach (`src/core/pipeline/coach.ts`) returns English text today; it is changed to also return a `{key, params}` pair so the UI can translate, and the English text is derived from the same key to keep one source of truth. The CLI and MCP always use English.
Properties: P-I1 key sets of `en` and `zh-TW` are equal; P-I2 for every key the placeholder set of `en` equals that of `zh-TW`; P-I3 `t` with unknown key returns the key and never throws.
## 8. Properties
- T1 tour index stays in range under any Next/Back sequence.
- F1 `validateFile` cap and NUL rule.
- C1 CLI report: for generated programs, `analyse` never throws and the sum of group counts equals the hazard count.
- C2 exit code is 0 iff status is `exited`.
- P1 every precache entry starts with the base.
- I1 to I3 as above.
## 9. Risks
- Playwright needs a browser download. If the sandbox has no network the e2e tests are written and wired but cannot be run here; this is reported honestly.
- The TypeScript 7 toolchain in this repo is new; esbuild and the MCP SDK are used only as bundler input and run with Node.
- Translating the whole UI touches most `src/ui` files; it is done last so the other tasks do not conflict, and v2 unit tests that match English strings keep using the English catalogue.
