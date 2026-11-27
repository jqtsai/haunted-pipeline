# Glossary: 简体中文 (Simplified Chinese), `zh-CN`

Status: AI translation. No native speaker has reviewed it. Do not describe this translation as reviewed.

Every term below is checked by `tests/ui/i18n.glossary.test.ts`: the translation must appear in each listed message key of `src/ui/i18n/langs/zh-CN.ts`. When you change a term, change it here and in the messages together.

Not translated in any language: MIPS mnemonics and pseudo-instructions, register names (`$t0`), code, hazard badges (RAW, LOAD, BRANCH, FLUSH) and the stage names IF, ID, EX, MEM, WB.

| English | zh-CN | Message keys that must contain it |
|---|---|---|
| stall | 停顿 | stage.stall, tot.stall |
| flush | 冲刷 | stage.flush, tot.flush |
| forwarding | 转发 | fwd.label, tot.colForwarding |
| hazard | 冒险 | g.kind.raw, g.kind.control |
| load-use hazard | 加载-使用冒险 | g.kind.load-use |
| branch delay slot | 延迟槽 | delay.help |
| cache hit | 命中 | cache.hits |
| cache miss | 缺失 | cache.misses |
| compulsory miss | 强制 | cache.reason.compulsory |
| capacity miss | 容量 | cache.reason.capacity |
| conflict miss | 冲突 | cache.reason.conflict |
| ghost | 幽灵 | h.hazards |
| exorcise | 驱除 | summary.done |
| register | 寄存器 | reg.register |
| write-back | 写回 | cache.writeBack |
| write-through | 写直达 | cache.writeThrough |
| direct-mapped | 直接映射 | cache.direct |
| branch predictor | 分支预测器 | pred.label |
| time travel | 时间回溯 | h.timetravel |
| tag | 标记 | cache.tag |
| dirty | 已修改 | cache.dirty |
| set | 组 | cache.set |
| block | 块 | cache.block |
| miss penalty | 缺失代价 | cache.penalty |
| associativity | 相联度 | cache.ways |
| assemble | 汇编 | ctl.assemble |

v6 additions (result card, Advanced settings, friendly error lines and empty states, keys `card.*`, `ghost.*`, `next.*`, `ctl.advanced` and the rewritten empty-state messages): machine-translated by Kiro, **not reviewed by a native speaker**. This includes Traditional Chinese: the v6 strings of `zh-TW` were written by the AI, like the rest of the Traditional Chinese text.

v7 Field Notes browser microcopy (`src/ui/i18n/uiCopy.ts`): machine-translated by Kiro, **not reviewed by a native speaker**. It keeps the existing message keys and placeholders; the base catalogue remains unchanged so CLI and MCP wording does not change.
