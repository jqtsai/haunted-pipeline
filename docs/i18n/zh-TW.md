# Glossary: 繁體中文 (Traditional Chinese), `zh-TW`

Status: AI translation. No native speaker has reviewed it. It was the first translation, written by an AI model (Kiro) in v3. Do not describe this translation as reviewed.

Every term below is checked by `tests/ui/i18n.glossary.test.ts`: the translation must appear in each listed message key of `src/ui/i18n/langs/zh-TW.ts`. When you change a term, change it here and in the messages together.

Not translated in any language: MIPS mnemonics and pseudo-instructions, register names (`$t0`), code, hazard badges (RAW, LOAD, BRANCH, FLUSH) and the stage names IF, ID, EX, MEM, WB.

| English | zh-TW | Message keys that must contain it |
|---|---|---|
| stall | 停頓 | stage.stall, tot.stall |
| flush | 清除 | stage.flush, tot.flush |
| forwarding | 轉送 | fwd.label, tot.colForwarding |
| hazard | 危障 | g.kind.raw, g.kind.control |
| load-use hazard | 載入後使用危障 | g.kind.load-use |
| branch delay slot | 延遲槽 | delay.help |
| cache hit | 命中 | cache.hits |
| cache miss | 失誤 | cache.misses |
| compulsory miss | 強制 | cache.reason.compulsory |
| capacity miss | 容量 | cache.reason.capacity |
| conflict miss | 衝突 | cache.reason.conflict |
| ghost | 幽靈 | h.hazards |
| exorcise | 驅除 | summary.done |
| register | 暫存器 | reg.register |
| write-back | 寫回 | cache.writeBack |
| write-through | 直寫 | cache.writeThrough |
| direct-mapped | 直接映射 | cache.direct |
| branch predictor | 分支預測器 | pred.label |
| time travel | 時光倒流 | h.timetravel |
| tag | 標籤 | cache.tag |
| dirty | 已修改 | cache.dirty |
| set | 組 | cache.set |
| block | 區塊 | cache.block |
| miss penalty | 失誤懲罰 | cache.penalty |
| associativity | 關聯度 | cache.ways |
| assemble | 組譯 | ctl.assemble |

v6 additions (result card, Advanced settings, friendly error lines and empty states, keys `card.*`, `ghost.*`, `next.*`, `ctl.advanced` and the rewritten empty-state messages): machine-translated by Kiro, **not reviewed by a native speaker**. This includes Traditional Chinese: the v6 strings of `zh-TW` were written by the AI, like the rest of the Traditional Chinese text.

v7 Field Notes browser microcopy (`src/ui/i18n/uiCopy.ts`): machine-translated by Kiro, **not reviewed by a native speaker**. It keeps the existing message keys and placeholders; the base catalogue remains unchanged so CLI and MCP wording does not change.
