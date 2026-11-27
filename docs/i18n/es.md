# Glossary: Español (Spanish), `es`

Status: AI translation. No native speaker has reviewed it. Do not describe this translation as reviewed.

Every term below is checked by `tests/ui/i18n.glossary.test.ts` (ignoring letter case): the translation must appear in each listed message key of `src/ui/i18n/langs/es.ts`. When you change a term, change it here and in the messages together.

Not translated in any language: MIPS mnemonics and pseudo-instructions, register names (`$t0`), code, hazard badges (RAW, LOAD, BRANCH, FLUSH) and the stage names IF, ID, EX, MEM, WB.

| English | es | Message keys that must contain it |
|---|---|---|
| stall | parada | stage.stall, tot.stall |
| flush | vaciado | stage.flush, tot.flush |
| forwarding | adelantamiento | fwd.label, tot.colForwarding |
| hazard | riesgo | g.kind.raw, g.kind.control |
| load-use hazard | riesgo carga-uso | g.kind.load-use |
| branch delay slot | ranura de retardo | delay.help |
| cache hit | acierto | cache.hits |
| cache miss | fallo | cache.misses |
| compulsory miss | forzoso | cache.reason.compulsory |
| capacity miss | capacidad | cache.reason.capacity |
| conflict miss | conflicto | cache.reason.conflict |
| ghost | fantasma | h.hazards |
| exorcise | exorcizar | summary.todo |
| register | registro | reg.register |
| write-back | write-back | cache.writeBack |
| write-through | write-through | cache.writeThrough |
| direct-mapped | correspondencia directa | cache.direct |
| branch predictor | predictor de saltos | pred.label |
| time travel | viaje en el tiempo | h.timetravel |
| tag | etiqueta | cache.tag |
| dirty | modificado | cache.dirty |
| set | conjunto | cache.set |
| block | bloque | cache.block |
| miss penalty | penalización por fallo | cache.penalty |
| associativity | asociatividad | cache.ways |
| assemble | ensamblar | ctl.assemble |

v6 additions (result card, Advanced settings, friendly error lines and empty states, keys `card.*`, `ghost.*`, `next.*`, `ctl.advanced` and the rewritten empty-state messages): machine-translated by Kiro, **not reviewed by a native speaker**. This includes Traditional Chinese: the v6 strings of `zh-TW` were written by the AI, like the rest of the Traditional Chinese text.

v7 Field Notes browser microcopy (`src/ui/i18n/uiCopy.ts`): machine-translated by Kiro, **not reviewed by a native speaker**. It keeps the existing message keys and placeholders; the base catalogue remains unchanged so CLI and MCP wording does not change.
