# Japanese Word Hint

在 VS Code 输入罗马字、假名或汉字时，从本地词库补全日语单词。候选详情可显示读音、罗马字、词性及日文、简体中文、英文释义，悬停可以查词。

## 安装

在 [GitHub Releases](https://github.com/Itukas/japanese-word-hint/releases/latest) 下载 VSIX，然后在 VS Code 命令面板运行 **Extensions: Install from VSIX...**。词库已经包含在扩展内，可以离线使用。

打开 Markdown、纯文本或 LaTeX 文档后输入：

| 输入 | 候选示例 |
| --- | --- |
| taberu | 食べる |
| たべ | 食べる |
| タベル | 食べる |
| 食べ | 食べる |

按 Tab 或 Enter 接受候选。可用 Ctrl+Space 手动打开补全列表。右键菜单可打开完整词条、添加个人词或忽略某个词。和本地参考扩展一致，补全按词频等级优先，其次按词长；引号、网址、Markdown 代码与 LaTeX 数学等区域沿用原有触发限制。日文连续文本使用词语分段辅助查找，复合词与活用形式的命中取决于词典收录及分段结果。

## 设置

~~~json
{
  "japaneseWordHint.meaningLanguages": ["jp", "zh", "en"],
  "japaneseWordHint.completionMeaningLimit": 1,
  "japaneseWordHint.hoverMeaningLimit": 6,
  "japaneseWordHint.romajiEnabled": true,
  "japaneseWordHint.showConjugations": false,
  "japaneseWordHint.languages": ["markdown", "latex", "plaintext"],
  "japaneseWordHint.minPrefixLength": 2,
  "japaneseWordHint.maxResults": 100
}
~~~

meaningLanguages 决定补全、悬停和完整词条的释义语言及顺序。只看日文可设为 ["jp"]，只看简体中文和英文可设为 ["zh", "en"]，设为 [] 时仍显示读音和词性。若日语候选与英文扩展一起出现，可关闭罗马字或限制日语扩展生效的文件类型。罗马字支持常见输入法拼法，例如 tassha、tassya、tasshya 都能补全「達者」，huzisan 和 fujisan 都能补全「富士山」。

completionMeaningLimit 和 hoverMeaningLimit 分别控制补全详情与悬停中每种语言最多显示多少条释义。设为 0 显示所选语言的全部释义。完整词条始终显示所选语言的全部释义。释义用 JP、CN、EN 标记，每种语言放在一行。有对应例句时，在释义上方显示一条日文用例。

日文例句来自 [Tatoeba](https://tatoeba.org/en/downloads) 及其贡献者，采用 [CC BY 2.0 France](https://creativecommons.org/licenses/by/2.0/fr/)。贡献者、原句 ID 和提取方法见[例句来源与许可](dictionary/README.md#日文例句)。

设置 showConjugations 为 true，可在补全详情、悬停和完整词条显示现代日语动词及形容词的常见活用。标签使用日文，例如「辞書形：食べる」「使役形：食べさせる」。活用根据 JMdict 的词性生成。词库没有识别到活用类别时省略。参见[文部科学省动词活用表](https://tsunagarujp.mext.go.jp/assets/download/conjugation_of_verbs_2_ver202404.pdf)和[东京大学 OJAD](https://www.gavo.t.u-tokyo.ac.jp/ojad/search)。

## 下载词库 JSON

可下载[完整词库 ZIP](https://github.com/Itukas/japanese-word-hint/releases/download/v0.1.0/tomoshi-vscode-dictionary-v2026-11-16.zip)，也可先查看[词条 JSON 样例](dictionary/sample.json)。解压后的 UTF-8 JSON 根对象包含 provenance、stats 和 entries。每个词条有 word、reading、romaji、pos、meaning_jp、meaning_zh、meaning_en、meaning_zh_tw，另有写法、读音变体和来源字段。日文释义有 70,672 条词条来自日语 Wiktionary、146,834 条词条来自 Tomoshi 基于 JMdict 的 AI 生成内容。四种释义各覆盖 217,506 条词条。

扩展代码采用 GPL-3.0-only，词库采用 CC BY-SA 4.0。详见[词库来源与许可](dictionary/README.md)及[代码来源](THIRD_PARTY_NOTICES.md)。

## 本地构建

准备 GitHub Release 内解压后的 JSON。在 Node.js 22 或以上运行：

~~~sh
npm ci
npm run build -- /path/to/tomoshi-vscode-dictionary.json
npm test
npm run package
~~~

从 Tomoshi SQLite 重做 JSON 时，先解压上游 .db.zst，再执行 python scripts/extract-dictionary.py /path/to/tomoshi-dict-open.db /path/to/extracted.json，最后执行 npm run build -- /path/to/extracted.json /path/to/tomoshi-vscode-dictionary.json 添加罗马字并构建扩展数据。
