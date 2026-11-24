---
inclusion: always
---
# Tech stack and engineering rules

- TypeScript (strict) + Vite, static output deployable to GitHub Pages (`base` set for a project page).
- UI: plain DOM or a small library (Preact or Lit). No heavy UI framework, no CSS framework required.
- Tests: Vitest for unit tests, fast-check for property-based tests. `npm test` must run everything headless.
- No runtime network calls. No external fonts or CDNs at runtime (bundle everything).
- Keep the simulator core (assembler, CPU, pipeline model) pure and framework-free so it can be property-tested.
- Deterministic: the same program and settings always produce the same trace.
- Every module that implements an ISA or pipeline rule cites the rule from `mips-subset.md` in a comment.
- Prefer small, reviewable commits; each completed task in tasks.md should leave `npm test` and `npm run build` green.
- License: MIT (LICENSE at repo root). README must explain how to run locally and how to deploy.
