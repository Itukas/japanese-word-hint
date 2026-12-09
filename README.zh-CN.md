# Japanese Word Hint

<img src="images/japanese-word-hint.png" alt="Japanese Word Hint 三语补全图标" width="112" height="112" />

[English](README.md) · 简体中文 · [日本語](README.ja.md)

在 VS Code 里补全日语、英语和韩语单词，鼠标悬停即可查词。词库下载完成后可离线使用，默认支持 Markdown、纯文本和 LaTeX。

- **日语**支持假名、汉字和罗马字输入，可查看读音、音调、词性、日中英释义、例句，以及可选的活用。
- **英语**可将 `hell` 补全为 `hello`，并显示可用的音标、释义和用法。悬停也能从部分变形词查回原词，例如 `kept` → `keep`。开启 `japaneseWordHint.englishEnabled` 可下载英文词库。
- **韩语**输入一个韩文音节即可补全。悬停可查看发音、词性、韩中日英释义、例句和词库收录的活用。开启 `japaneseWordHint.koreanEnabled` 可下载韩语词库。韩语罗马字输入有独立开关，默认关闭。
- **完整词条和个人词表**可通过右键菜单使用。你可以查看完整释义，把姓名或术语加入个人词表，或隐藏不想看到的词。匹配的个人词会优先出现在日语补全中。
- **显示设置**支持分别调整三种语言的补全候选数，默认各 20 个。还可设置日语和韩语释义的语言与顺序、调整释义条数、分别开关补全和悬停，以及为其他编辑器语言模式启用扩展。

## 可以拿来做什么

- **上班摸鱼背单词** · 任务间隙打开一个 Markdown 草稿，随手记几个日语或英语单词。
- **写双语笔记和草稿** · 写会议记录、技术文档或邮件时，遇到生词直接在编辑器里查。
- **练日语和英语** · 边输入边查日语音调、例句和活用，或核对英语音标和用法。

## 使用示例
<img width="761" height="374" alt="Japanese word completion and dictionary details" src="https://github.com/user-attachments/assets/1f1be859-91f9-41e6-80ed-30608769afff" />

### 鼠标悬停查词

**下面的图都是把鼠标悬停在单词或罗马字上，就能显示释义。** 英文词条按可识别的词义编号分段，例句单独列出。日文例句在同一行以粗体 **例文** 开头。

**英文 · `keep`**

![英文 · keep](images/hover-english-keep.png)

**日文 · `kaihou` → 開放**

![日文 · kaihou → 開放](images/hover-japanese-kaihou.png)

**日文 · 躊躇う**

![日文 · 躊躇う](images/hover-japanese-tamerau.png)

**韩语 · `가다`（去）**

![Korean hover example for 가다](images/hover-korean-gada.png)

## 安装

在 [GitHub Releases](https://github.com/Itukas/japanese-word-hint/releases/latest) 下载 VSIX，然后在 VS Code 命令面板运行 **Extensions: Install from VSIX...**。轻量安装包会在扩展首次启用时从 GitHub 下载约 84 MB 的已校验词库数据并缓存 217,506 条词条，之后可离线补全和查词。首次下载中断时，可在命令面板运行 **Japanese Word Hint: 下载离线词库** 重试。需要首次安装也离线时，可使用 [v0.1.7 完整版](https://github.com/Itukas/japanese-word-hint/releases/tag/v0.1.7)。

打开 Markdown、纯文本或 LaTeX 文档后输入：

| 输入 | 候选示例 |
| --- | --- |
| taberu | 食べる |
| たべ | 食べる |
| タベル | 食べる |
| 食べ | 食べる |

按 Tab 或 Enter 接受候选。可用 Ctrl+Space 手动打开补全列表。右键菜单可打开完整词条、添加个人词或忽略某个词。和本地参考扩展一致，补全按词频等级优先，其次按词长；引号、网址、Markdown 代码与 LaTeX 数学等区域沿用原有触发限制。日文连续文本使用词语分段辅助查找，复合词与活用形式的命中取决于词典收录及分段结果。

## 离线词典查询流程

```mermaid
flowchart TD
    A["现有 .json.gz 词库分片"] --> B["会话首次访问该分片"]
    B --> C["解压 JSON 并构建二进制索引"]
    C --> D["排序检索键与宽前缀 Top 20"]
    C --> E["临时压缩释义块"]
    F["前缀查询"] --> D
    D --> G["按原顺序返回候选并在过滤后补足"]
    G -->|选中候选| H["选中补全候选或精确悬停命中"]
    D -->|悬停精确查词| H
    H --> I["按偏移读取并解压所需的释义块"]
    E --> I
```

扩展在原位置读取现有日、英、韩词库。VS Code 会话内复用生成的索引，正常退出时清理临时文件。首次访问分片包含转换开销，后续查询复用索引，选中补全候选时才加载详情。

## 可选英文词典

英语音标可区分 **BrE**（英音）和 **AmE**（美音）。只有一种口音资料时只显示该项，两种都缺失时显示原词库音标。

在 VS Code 用户设置中勾选 **启用英文词典**。开启后会从[英文词库 Release](https://github.com/Itukas/japanese-word-hint/releases/tag/english-dictionary-v2026-12-04)一次下载完整词库（约 8.2 MB）。

悬停时优先查原词。查不到时，若词形索引有收录，会显示对应的词条，例如 `children → child`、`swimming → swim`。

| 英文设置 | 默认值 | 作用 |
| --- | --- | --- |
| `japaneseWordHint.englishEnabled` | `false` | 启用英文查词和完整词库下载。关闭会取消下载并释放内存缓存，已校验的磁盘文件可复用。 |
| `japaneseWordHint.englishMaxResults` | `20` | 每次最多显示的英文候选数，范围 1–1000。 |
| `japaneseWordHint.englishShowPhonetics` | `true` | 在候选右侧显示可用音标。 |

获得再分发许可的词库可将 `manifest.json` 和 a–z GZIP 分片放在同一个独立的版本化 Release 中。扩展在同一条进度提示中下载清单和所有缺少的分片，校验大小和 SHA256 后可离线复用。手动取消下载后，关闭再开启英文设置即可重试。默认来源为单独发布的、已获再分发授权的英文词库。参见[英文词库授权声明](THIRD_PARTY_NOTICES.md#optional-english-dictionary)。

## 设置

扩展界面跟随 VS Code 的显示语言，支持简体中文和日文，其他语言使用英文。词性始终使用日文，例如「一段動詞・自動詞」「ラ行五段動詞・他動詞」「形容詞」。释义语言由下方设置独立控制。

在 VS Code 按 Ctrl+, 打开设置，搜索 Japanese Word Hint。也可以在命令面板运行 **Preferences: Open User Settings (JSON)**，将需要覆盖的选项写入用户设置。只想在当前项目生效时，可写入项目的 `.vscode/settings.json`。

### 启用范围

| 配置项 | 默认值 | 作用 |
| --- | --- | --- |
| `japaneseWordHint.enabled` | `true` | 扩展总开关。关闭后，词典补全、悬停释义及右键词典菜单停用。 |
| `japaneseWordHint.completionEnabled` | `true` | 控制词典补全。关闭后仍可悬停查词。 |
| `japaneseWordHint.hoverEnabled` | `true` | 单独控制鼠标悬停释义。关闭后仍可使用补全和右键菜单的「查看完整词条」。 |
| `japaneseWordHint.languages` | `["markdown", "latex", "plaintext"]` | 扩展启用的 VS Code 编辑器语言 ID。可加入 `java`、`python` 等。此数组是完整列表，添加一种语言时要一并保留仍需启用的语言。空数组停用本扩展的补全、悬停和右键词典菜单。 |

### 文件类型与语言 ID

此设置同时控制日语和英语的补全、悬停查词和右键词典菜单。英语还需单独勾选「启用英文词典」。

扩展按当前编辑器的语言模式识别文件。点击 VS Code 右下角的语言名称，或在命令面板运行 **Change Language Mode（更改语言模式）**。任何已注册的语言 ID 都可以添加，例如 `.tsx` 对应 `typescriptreact`。如果找不到对应语言模式，先安装提供该模式的扩展。

| 文件类型 | 语言 ID |
| --- | --- |
| 默认启用 | `markdown`, `latex`, `plaintext` |
| 常见可添加项 | `java`, `python`, `javascript`, `javascriptreact`, `typescript`, `typescriptreact`, `c`, `cpp`, `csharp`, `go`, `rust`, `sql`, `html`, `json`, `jsonc`, `yaml` |

这个数组会替换默认列表。想保留默认文件类型，并添加 Java 和 Python，可以在用户设置或工作区设置中写入：

~~~json
{
  "japaneseWordHint.languages": ["markdown", "latex", "plaintext", "java", "python"]
}
~~~

设为空数组 `[]` 会停用这些编辑器功能。代码文件没有自动弹出候选时，可以按 `Ctrl+Space` 手动触发。

[VS Code Language Identifiers](https://code.visualstudio.com/docs/languages/identifiers)

### 触发方式与候选数量

| 配置项 | 默认值 | 作用 |
| --- | --- | --- |
| `japaneseWordHint.romajiEnabled` | `true` | 启用罗马字补全和查词。关闭后仍能用假名和汉字，已启用的英文词典也可继续使用。 |
| `japaneseWordHint.minPrefixLength` | `2` | 补全前缀的最低字符数，范围 1–10。默认输入两个字符才给出候选，例如 たべ、食べ或 ta。Ctrl+Space 手动触发时也遵循此限制。 |
| `japaneseWordHint.maxResults` | `20` | 每次最多提供的日语补全候选数，范围 1–1000。此项只限制 Japanese Word Hint 的候选数。 |

罗马字兼容常见的输入法拼法。例如 `tassha`、`tassya`、`tasshya` 都能补全「達者」，`huzisan` 和 `fujisan` 都能补全「富士山」。VS Code 的 `editor.quickSuggestions` 控制是否自动弹出候选列表。若关闭自动提示，可用 Ctrl+Space 手动调用。

### 释义、例句与活用

| 配置项 | 默认值 | 作用 |
| --- | --- | --- |
| `japaneseWordHint.meaningLanguages` | `["jp", "zh", "en"]` | 选择补全详情、悬停和完整词条的释义语言，按数组顺序展示。`jp` 对应日文（JP），`zh` 对应简体中文（CN），`en` 对应英文（EN）。例如 `["zh", "jp"]` 会先显示中文，再显示日文。空数组隐藏释义和例句，单词、读音、词性及已开启的活用仍可显示。 |
| `japaneseWordHint.completionMeaningLimit` | `1` | 补全详情中，每种已选语言最多显示的释义条数。接受非负整数，0 表示显示该语言的全部释义。 |
| `japaneseWordHint.hoverMeaningLimit` | `6` | 悬停释义中，每种已选语言最多显示的释义条数。接受非负整数，0 表示显示该语言的全部释义。 |
| `japaneseWordHint.showConjugations` | `false` | 开启后，在补全详情、悬停和完整词条的释义下方显示可识别的现代日语动词及形容词的常见活用。标签使用日文，例如「辞書形：食べる」「て形：食べて」「使役形：食べさせる」。 |

「查看完整词条」会显示所选语言的全部释义。每种语言的多条释义排在同一行，空间不足时由 VS Code 自动换行。有匹配例句时，会在释义上方显示一条日文例句，两者之间空一行。例句来自 [Tatoeba](https://tatoeba.org/en/downloads) 及其贡献者，采用 [CC BY 2.0 France](https://creativecommons.org/licenses/by/2.0/fr/)。贡献者、原句 ID 和提取方法见[例句来源与许可](dictionary/README.md#日文例句)。

活用根据 JMdict 的词性生成。词库未标出受支持的活用类别时，词条省略活用区。参见[文部科学省动词活用表](https://tsunagarujp.mext.go.jp/assets/download/conjugation_of_verbs_2_ver202404.pdf)和[东京大学 OJAD](https://www.gavo.t.u-tokyo.ac.jp/ojad/search)。

### 个人词表与忽略词

| 配置项 | 默认值 | 作用 |
| --- | --- | --- |
| `japaneseWordHint.userWords` | `[]` | 字符串数组。自定义词在匹配前缀时优先列出，适合添加姓名、术语或项目用词。仅收录在个人词表中的词在查词时会显示「个人词表」提示。 |
| `japaneseWordHint.ignoredWords` | `[]` | 字符串数组。匹配的词会从日语候选、悬停和完整查词中隐藏。想屏蔽某个词条在不同读音或罗马字拼法下的候选时，填候选列表中显示的词条写法。 |

将光标放在词上，或先选中文字，再从右键菜单选择「添加到个人词表」或「忽略单词」，可把对应项写入用户设置。如在工作区设置了同名词表，该工作区使用自己的列表。要恢复显示，从 `ignoredWords` 删除对应字符串即可。

### 配置示例

保留默认文件类型、额外启用 Java，补全显示日文和简体中文各两条，悬停显示这两种语言的全部释义，同时开启活用。

~~~json
{
  "japaneseWordHint.languages": ["markdown", "latex", "plaintext", "java"],
  "japaneseWordHint.meaningLanguages": ["jp", "zh"],
  "japaneseWordHint.completionMeaningLimit": 2,
  "japaneseWordHint.hoverMeaningLimit": 0,
  "japaneseWordHint.showConjugations": true,
  "japaneseWordHint.userWords": ["設計レビュー"],
  "japaneseWordHint.ignoredWords": ["食べるラー油"]
}
~~~

## 下载词库 JSON

可下载[完整词库 ZIP](https://github.com/Itukas/japanese-word-hint/releases/download/v0.1.0/tomoshi-vscode-dictionary-v2026-11-16.zip)，也可先查看[词条 JSON 样例](dictionary/sample.json)。解压后的 UTF-8 JSON 根对象包含 provenance、stats 和 entries。每个词条有 word、reading、romaji、pos、meaning_jp、meaning_zh、meaning_en、meaning_zh_tw，另有写法、读音变体和来源字段。日文释义有 70,672 条词条来自日语 Wiktionary、146,834 条词条来自 Tomoshi 基于 JMdict 的 AI 生成内容。完整词书共收录 217,506 条词条。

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

## 可选韩语离线词典

开启 `japaneseWordHint.koreanEnabled`（默认关闭）后，扩展会单独下载韩语词库并校验 SHA256，下载后可离线查询。关闭韩语会取消正在进行的下载并释放内存缓存。已校验的磁盘分片可以在下次开启时复用。

输入一个完整韩文音节即可补全，默认最多 20 项。支持组合和分解形式的韩文及兼容字母。已有完整音节时，末尾尚未成音节的初声可继续缩小候选范围。悬停可查看发音、词性、韩中日英义项和例句。用右键菜单中的完整词条命令可查看所有义项和同形词。

| 设置 | 默认值 | 用途 |
| --- | --- | --- |
| `japaneseWordHint.koreanMaxResults` | `20` | 限制韩语候选数量。 |
| `japaneseWordHint.koreanRomajiEnabled` | `false` | 从两个罗马字母开始查询。索引使用韩文拼写和词典发音推导的近似拼法。 |
| `japaneseWordHint.koreanShowConjugations` | `true` | 显示词典收录的活用。悬停按词头查询。 |
| `japaneseWordHint.koreanMeaningLanguages` | `["ko", "zh", "ja", "en"]` | 选择释义语言及显示顺序。 |

[词库署名和构建说明](dictionary/KOREAN-NOTICE.md)
