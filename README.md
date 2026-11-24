# Haunted Pipeline

A zero-install, browser-only MIPS simulator for computer-organization courses. Paste the program you wrote for class, press Run, and see every pipeline hazard as a ghost on a 5-stage timeline, with a one-sentence explanation.

Status: under construction (Kiroween 2026). The assembler is being built first.

## Run locally

Requires Node.js 22 or later.

```sh
npm install
npm run dev       # starts the Vite dev server
```

## Test and build

```sh
npm test          # all unit and property-based tests, headless (Vitest + fast-check)
npm run build     # type-check, then build static files into dist/
npm run preview   # serve the built dist/ locally
```

## Deploy to GitHub Pages

1. Push the repository to GitHub as `haunted-pipeline`. If you use another name, change `base` in `vite.config.ts` to `/<repo-name>/`.
2. In the repository settings, open **Pages** and set **Source** to **GitHub Actions**.
3. Every push to `main` runs `.github/workflows/pages.yml`, which tests, builds and publishes `dist/`.

The site makes no network calls at runtime and works offline once loaded.

## Project docs

- Steering (source of truth for the MIPS subset and pipeline rules): `.kiro/steering/`
- Spec: `.kiro/specs/haunted-pipeline-mvp/` (requirements, design, tasks)

## License

MIT, see `LICENSE`.
