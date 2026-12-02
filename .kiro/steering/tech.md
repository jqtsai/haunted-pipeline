---
inclusion: always
---
# Tech stack and engineering rules

- Language and build: TypeScript in strict mode with Vite. The output is static and deployable to GitHub Pages, with `base` set for a project page.
- UI: plain DOM or a small library (Preact or Lit). No heavy UI framework; a CSS framework is not required.
- Tests: Vitest for unit tests and fast-check for property-based tests. `npm test` runs everything headless.
- No network calls at runtime. No external fonts or CDNs at runtime; bundle everything.
- The simulator core (assembler, CPU, pipeline model) stays pure and free of any framework, so it can be property-tested.
- Runs are deterministic: the same program and settings always give the same trace.
- Every module that implements an ISA or pipeline rule cites that rule from `mips-subset.md` in a comment.
- Prefer small commits that are easy to review. Each finished task in tasks.md leaves `npm test` and `npm run build` green.
- License: MIT, with LICENSE at the repository root. The README explains how to run the project locally and how to deploy it.
- Heavy runs (the full `npm run e2e`, `npm run mutate`, a large `npm run mars-diff`) overload the owner's laptop, so run them on GitHub. Use Actions (`pages.yml` runs test, build and e2e on every push to main) or the owner's GitHub Codespace for this repo (in a new one, run `npm ci && npx playwright install --with-deps chromium`). A codespace has only what has been pushed, and a push to main deploys Pages, so ask the owner before pushing. With the GitHub CLI (`gh`, authorized with the `codespace` scope) these can be started from your own terminal: `gh codespace list`, then `gh codespace ssh -c <name> -- 'cd /workspaces/haunted-pipeline && git pull && npm run e2e'`. `gh run list` and `gh run watch` show the Actions results.
