# Glossary: 한국어 (Korean), `ko`

Status: AI translation. No native speaker has reviewed it. Do not describe this translation as reviewed.

Every term below is checked by `tests/ui/i18n.glossary.test.ts` (ignoring letter case): the translation must appear in each listed message key of `src/ui/i18n/langs/ko.ts`. When you change a term, change it here and in the messages together.

Not translated in any language: MIPS mnemonics and pseudo-instructions, register names (`$t0`), code, hazard badges (RAW, LOAD, BRANCH, FLUSH) and the stage names IF, ID, EX, MEM, WB.

| English | ko | Message keys that must contain it |
|---|---|---|
| stall | 스톨 | stage.stall, tot.stall |
| flush | 플러시 | stage.flush, tot.flush |
| forwarding | 포워딩 | fwd.label, tot.colForwarding |
| hazard | 해저드 | g.kind.raw, g.kind.control |
| load-use hazard | 로드-사용 해저드 | g.kind.load-use |
| branch delay slot | 분기 지연 슬롯 | delay.help |
| cache hit | 히트 | cache.hits |
| cache miss | 미스 | cache.misses |
| compulsory miss | 강제 | cache.reason.compulsory |
| capacity miss | 용량 | cache.reason.capacity |
| conflict miss | 충돌 | cache.reason.conflict |
| ghost | 유령 | h.hazards |
| exorcise | 퇴마 | summary.done |
| register | 레지스터 | reg.register |
| write-back | 라이트백 | cache.writeBack |
| write-through | 라이트스루 | cache.writeThrough |
| direct-mapped | 직접 사상 | cache.direct |
| branch predictor | 분기 예측기 | pred.label |
| time travel | 시간 여행 | h.timetravel |
| tag | 태그 | cache.tag |
| dirty | 더티 | cache.dirty |
| set | 세트 | cache.set |
| block | 블록 | cache.block |
| miss penalty | 미스 페널티 | cache.penalty |
| associativity | 연관도 | cache.ways |
| assemble | 어셈블 | ctl.assemble |

v6 additions (result card, Advanced settings, friendly error lines and empty states, keys `card.*`, `ghost.*`, `next.*`, `ctl.advanced` and the rewritten empty-state messages): machine-translated by Kiro, **not reviewed by a native speaker**. This includes Traditional Chinese: the v6 strings of `zh-TW` were written by the AI, like the rest of the Traditional Chinese text.

v7 Field Notes browser microcopy (`src/ui/i18n/uiCopy.ts`): machine-translated by Kiro, **not reviewed by a native speaker**. It keeps the existing message keys and placeholders; the base catalogue remains unchanged so CLI and MCP wording does not change.
