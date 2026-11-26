# Glossary: 日本語 (Japanese), `ja`

Status: AI translation. No native speaker has reviewed it. Do not describe this translation as reviewed.

Every term below is checked by `tests/ui/i18n.glossary.test.ts`: the translation must appear in each listed message key of `src/ui/i18n/langs/ja.ts`. When you change a term, change it here and in the messages together.

Not translated in any language: MIPS mnemonics and pseudo-instructions, register names (`$t0`), code, hazard badges (RAW, LOAD, BRANCH, FLUSH) and the stage names IF, ID, EX, MEM, WB.

| English | ja | Message keys that must contain it |
|---|---|---|
| stall | ストール | stage.stall, tot.stall |
| flush | フラッシュ | stage.flush, tot.flush |
| forwarding | フォワーディング | fwd.label, tot.colForwarding |
| hazard | ハザード | g.kind.raw, g.kind.control |
| load-use hazard | ロード使用ハザード | g.kind.load-use |
| branch delay slot | 分岐遅延スロット | delay.help |
| cache hit | ヒット | cache.hits |
| cache miss | ミス | cache.misses |
| compulsory miss | 強制 | cache.reason.compulsory |
| capacity miss | 容量 | cache.reason.capacity |
| conflict miss | 競合 | cache.reason.conflict |
| ghost | ゴースト | h.hazards |
| exorcise | 除霊 | summary.done |
| register | レジスタ | reg.register |
| write-back | ライトバック | cache.writeBack |
| write-through | ライトスルー | cache.writeThrough |
| direct-mapped | ダイレクトマップ | cache.direct |
| branch predictor | 分岐予測器 | pred.label |
| time travel | タイムトラベル | h.timetravel |
| tag | タグ | cache.tag |
| dirty | ダーティ | cache.dirty |
| set | セット | cache.set |
| block | ブロック | cache.block |
| miss penalty | ミスペナルティ | cache.penalty |
| associativity | 連想度 | cache.ways |
| assemble | アセンブル | ctl.assemble |
