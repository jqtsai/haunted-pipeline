# Glossary: Tiếng Việt (Vietnamese), `vi`

Status: AI translation. No native speaker has reviewed it. Do not describe this translation as reviewed.

Deliberate loanwords: Vietnamese computer-architecture courses use the English words stall, flush, forwarding, hazard, cache, tag, write-back and write-through, so the interface keeps them and explains them in Vietnamese around them. A native reviewer may prefer translations; change them here and in the messages together.

Every term below is checked by `tests/ui/i18n.glossary.test.ts` (ignoring letter case): the translation must appear in each listed message key of `src/ui/i18n/langs/vi.ts`. When you change a term, change it here and in the messages together.

Not translated in any language: MIPS mnemonics and pseudo-instructions, register names (`$t0`), code, hazard badges (RAW, LOAD, BRANCH, FLUSH) and the stage names IF, ID, EX, MEM, WB.

| English | vi | Message keys that must contain it |
|---|---|---|
| stall | stall | stage.stall, tot.stall |
| flush | flush | stage.flush, tot.flush |
| forwarding | forwarding | fwd.label, tot.colForwarding |
| hazard | hazard | g.kind.raw, g.kind.control |
| load-use hazard | hazard load-use | g.kind.load-use |
| branch delay slot | khe trễ | delay.help |
| cache hit | trúng | cache.hits |
| cache miss | trượt | cache.misses |
| compulsory miss | bắt buộc | cache.reason.compulsory |
| capacity miss | dung lượng | cache.reason.capacity |
| conflict miss | xung đột | cache.reason.conflict |
| ghost | bóng ma | h.hazards |
| exorcise | trừ tà | summary.done |
| register | thanh ghi | reg.register |
| write-back | write-back | cache.writeBack |
| write-through | write-through | cache.writeThrough |
| direct-mapped | ánh xạ trực tiếp | cache.direct |
| branch predictor | bộ dự đoán nhánh | pred.label |
| time travel | du hành thời gian | h.timetravel |
| tag | tag | cache.tag |
| dirty | đã sửa | cache.dirty |
| set | tập | cache.set |
| block | khối | cache.block |
| miss penalty | phạt khi trượt | cache.penalty |
| associativity | độ kết hợp | cache.ways |
| assemble | hợp dịch | ctl.assemble |

v6 additions (result card, Advanced settings, friendly error lines and empty states, keys `card.*`, `ghost.*`, `next.*`, `ctl.advanced` and the rewritten empty-state messages): machine-translated by Kiro, **not reviewed by a native speaker**. This includes Traditional Chinese: the v6 strings of `zh-TW` were written by the AI, like the rest of the Traditional Chinese text.

v7 Field Notes browser microcopy (`src/ui/i18n/uiCopy.ts`): machine-translated by Kiro, **not reviewed by a native speaker**. It keeps the existing message keys and placeholders; the base catalogue remains unchanged so CLI and MCP wording does not change.
