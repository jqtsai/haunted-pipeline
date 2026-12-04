---
inclusion: always
---
# Repository structure

```
/.kiro/                 specs, steering, hooks (committed, never gitignored)
/src/core/assembler/    lexer, parser, pseudo-instruction expansion, label resolution, error reporting
/src/core/cpu/          functional (single-cycle) simulator: registers, memory, syscalls
/src/core/pipeline/     5-stage timing model, hazard detection, forwarding, stalls, flushes
/src/ui/                editor, controls, register/memory panels, pipeline timeline, ghost explanations
/src/examples/          built-in .s example programs
/tests/                 unit tests and property-based tests (mirror src/ layout)
/scripts/config/        Playwright and mutation-testing configuration (run through npm scripts)
/docs/                  screenshots and notes for the Devpost write-up
```

The pipeline model takes the dynamic instruction stream produced by the functional simulator. It must not re-implement ALU semantics.
