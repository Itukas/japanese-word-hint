# 词库来源与许可

词库来自 [Tomoshi Open Data v2026-11-16](https://github.com/tomoshi-app/tomoshi-dict-data/releases/tag/v2026-11-16)。本词库 JSON 和扩展内的数据分片以 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 发布。

- 写法、假名、词性、英文释义来自 JMdict，© Electronic Dictionary Research and Development Group（EDRDG）。参考 [EDRDG 许可说明](https://www.edrdg.org/edrdg/licence.html)。
- 简体、繁体中文释义与基于 JMdict 生成的日文释义来自 Tomoshi（Y1Z）。日文来源标记为 wiktionary 的释义来自 [日语 Wiktionary](https://ja.wiktionary.org/) 的贡献者，由 [Wiktextract / kaikki.org](https://kaikki.org/) 提取。
- rank 来自 Tomoshi 根据 JMdict 优先标记计算的排序。JLPT 等级来自 Jonathan Waller 的社区资料，经 [yomitan-jlpt-vocab](https://github.com/stephenmk/yomitan-jlpt-vocab) 整理。
- 保留上游 [NOTICE](UPSTREAM-NOTICE.md) 和 [LICENSE](UPSTREAM-LICENSE.md)。完整 JSON 的 provenance 也带有下载地址、SHA-256 和逐字段归因。

本版本按 JMdict 词条 ID 合并数据，将各语言义项收集为去重后的字符串数组，选出与默认写法匹配的读音，保留异体与假名限制，并用 WanaKana 从假名派生罗马字。发布 JSON 保留简体与繁体，扩展展示日文、简体中文、英文。省略释义注音标记、例句及义项备注，各语种数组的下标可能对应不同义项。
