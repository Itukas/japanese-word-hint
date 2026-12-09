# Japanese Word Hint

<img src="images/japanese-word-hint.png" alt="Japanese Word Hint logo" width="112" height="112" />

English · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

Japanese, English, and Korean word completion and dictionary lookup in VS Code. After setup, the dictionaries work offline in Markdown, plain text, and LaTeX.

- **Japanese** supports kana, kanji, and romaji. See readings, pitch accent, parts of speech, Japanese, Chinese, and English definitions, examples, and optional conjugations.
- **English** can complete `hell` as `hello`. See available phonetic transcriptions, definitions, and usage. Hover can also look up some inflected forms, such as `kept` → `keep`. Enable `japaneseWordHint.englishEnabled` to download the dictionary.
- **Korean** completes from one Hangul syllable. Hover shows pronunciation, parts of speech, Korean, Chinese, Japanese, and English definitions, examples, and recorded forms. Enable `japaneseWordHint.koreanEnabled` to download the dictionary. Roman-letter lookup has its own switch and is off by default.
- **Full entries and personal vocabulary.** Right-click to view the full entry, add a word to your personal list, or hide a word. Matching personal words appear first in Japanese completion.
- **Display settings.** Each language defaults to 20 completion suggestions. You can set separate limits, choose the definition languages and their order for Japanese and Korean, adjust the definition count, toggle completion and hover independently, and enable other editor language modes.

## What you can use it for

- **A quick vocabulary break at work** · Learn a few words between tasks in a Markdown scratchpad.
- **Bilingual notes and drafts** · Write meeting notes, documentation, or email drafts and look up unfamiliar words in the editor.
- **Language study** · Review Japanese pitch accent and conjugations or check English pronunciation and usage as you type.

## Usage example

<img width="761" height="374" alt="Japanese word completion and dictionary details" src="https://github.com/user-attachments/assets/1f1be859-91f9-41e6-80ed-30608769afff" />

### Hover to look up a word

**All three screenshots show definitions opened simply by hovering over the word or romaji in the editor.** English entries separate numbered senses and examples where the dictionary marks them. Japanese example sentences start with the bold **例文** label on the same line.

**English · `keep`**

![English · keep](images/hover-english-keep.png)

**Japanese · `kaihou` → 開放**

![Japanese · kaihou → 開放](images/hover-japanese-kaihou.png)

**Japanese · 躊躇う**

![Japanese · 躊躇う](images/hover-japanese-tamerau.png)

**Korean · `가다` (to go)**

![Korean hover example for 가다](images/hover-korean-gada.png)

## Installation and first launch

Download the VSIX from [GitHub Releases](https://github.com/Itukas/japanese-word-hint/releases/latest), then run **Extensions: Install from VSIX...** in the VS Code Command Palette. When first enabled, the lightweight extension downloads and verifies the offline dictionary from GitHub (about 84 MB, 217,506 entries). Completion and lookup work offline once it has been cached.

In a Markdown, LaTeX, or plain text file, try taberu, たべ, or 食べ for 食べる. Tassha, tassya, and tasshya can all find 達者. Accept a suggestion with Tab or Enter, or press Ctrl+Space to open the list. Hover to see definitions, or use the editor context menu to show the full entry, add a personal word, or ignore a word.

## How offline lookup works

```mermaid
flowchart TD
    A["Existing .json.gz shard"] --> B["First access in the session"]
    B --> C["Decompress JSON and build the binary index"]
    C --> D["Sorted keys and Top 20 for broad prefixes"]
    C --> E["Temporary compressed definition blocks"]
    F["Prefix lookup"] --> D
    D --> G["Return ranked suggestions and fill after filtering"]
    G -->|Select a suggestion| H["Selected suggestion or exact hover match"]
    D -->|Hover exact lookup| H
    H --> I["Read and decompress the required definition block"]
    E --> I
```

The extension reads the existing Japanese, English and Korean dictionaries in place. It reuses the generated indexes during the VS Code session and clears the temporary files on normal exit. The first access to a shard includes conversion. Subsequent lookups reuse the index, and completion details load when you select a suggestion.

## Optional English dictionary

English pronunciations are labeled **BrE** and **AmE** when available. A single known accent appears on its own, and the dictionary’s original pronunciation is shown when no regional data is available.

Check **English Enabled** in VS Code User Settings. Enabling it downloads the complete English dictionary (about 8.2 MB) from the [English dictionary release](https://github.com/Itukas/japanese-word-hint/releases/tag/english-dictionary-v2026-12-04).

Hover first looks up the exact word. If the dictionary has no entry, supported forms such as `children` and `swimming` can show `children → child` and `swimming → swim`.

| English setting | Default | Details |
| --- | --- | --- |
| `japaneseWordHint.englishEnabled` | `false` | Enables English lookup and downloads the complete dictionary. Disabling it cancels downloads and releases the in-memory cache. Verified files stay available for reuse. |
| `japaneseWordHint.englishMaxResults` | `20` | Maximum English suggestions per request, 1–1,000. |
| `japaneseWordHint.englishShowPhonetics` | `true` | Show available phonetics beside suggestions. |

For redistributable data, host `manifest.json` and the a–z GZIP assets together in an independent, versioned release. The extension downloads the manifest and all missing shards with one progress notification, checks each shard's size and SHA256, and reuses verified files offline. To retry after cancelling, turn **English Enabled** off and back on. The default separate release contains the authorized English Word Hint dataset. See the [English data notice](THIRD_PARTY_NOTICES.md#optional-english-dictionary).

## Settings

Open VS Code Settings and search for **Japanese Word Hint**. To edit JSON directly, run **Preferences: Open User Settings (JSON)**. Use the workspace's .vscode/settings.json for project-specific values.

| Setting | Default | Details |
| --- | --- | --- |
| `japaneseWordHint.enabled` | `true` | Enable the extension's automatic completion, hover lookup, and context menu. |
| `japaneseWordHint.completionEnabled` | `true` | Enable dictionary completion. |
| `japaneseWordHint.hoverEnabled` | `true` | Show definitions on hover. The full-entry command is available separately. |
| `japaneseWordHint.romajiEnabled` | `true` | Enable romaji completion and lookup. Kana and kanji remain available when disabled. |
| `japaneseWordHint.languages` | `["markdown", "latex", "plaintext"]` | VS Code language IDs that enable completion, hover, and the context menu. Supply the complete list when adding Java or another language. |
| `japaneseWordHint.minPrefixLength` | `2` | Minimum number of characters for completion, 1–10. Applies to manual completion as well. |
| `japaneseWordHint.maxResults` | `20` | Maximum number of Japanese suggestions per request, 1–1,000. |
| `japaneseWordHint.meaningLanguages` | `["jp", "zh", "en"]` | Display order and languages. jp is Japanese (JP), zh is Simplified Chinese (CN), and en is English (EN). An empty list hides definitions and example sentences. |
| `japaneseWordHint.completionMeaningLimit` | `1` | Definitions per selected language in completion details. Use 0 for all definitions. |
| `japaneseWordHint.hoverMeaningLimit` | `6` | Definitions per selected language on hover. Use 0 for all definitions. The full entry always shows all definitions in the selected languages. |
| `japaneseWordHint.showConjugations` | `false` | Show Japanese conjugation labels for supported verbs and adjectives, such as 辞書形 and 使役形. |
| `japaneseWordHint.userWords` | `[]` | Personal words offered ahead of dictionary matches. |
| `japaneseWordHint.ignoredWords` | `[]` | Words to hide from completion, hover, and full-entry lookup. Use the word as displayed in the suggestion list to hide it across alternate spellings. |

The definition languages are independent of the VS Code display language.

~~~json
{
  "japaneseWordHint.meaningLanguages": ["jp", "zh", "en"],
  "japaneseWordHint.completionMeaningLimit": 2,
  "japaneseWordHint.hoverMeaningLimit": 0,
  "japaneseWordHint.showConjugations": true
}
~~~

### File types and language IDs

The setting applies to both Japanese and English completion, hover, and the context menu. English lookup also requires **English Enabled**.

VS Code uses the active editor's language mode. Check or change it in the status bar or with **Change Language Mode** (`Ctrl+K`, then `M` on Windows/Linux). You can add any registered language ID. For example, `.tsx` uses `typescriptreact`. If a mode is missing, install an extension that registers it.

| File types | Language IDs |
| --- | --- |
| Enabled by default | `markdown`, `latex`, `plaintext` |
| Common additions | `java`, `python`, `javascript`, `javascriptreact`, `typescript`, `typescriptreact`, `c`, `cpp`, `csharp`, `go`, `rust`, `sql`, `html`, `json`, `jsonc`, `yaml` |

Keep the defaults in the array if you still want them. For example, to add Java and Python to your user or workspace settings:

~~~json
{
  "japaneseWordHint.languages": ["markdown", "latex", "plaintext", "java", "python"]
}
~~~

An empty array disables these editor features. In code files, use `Ctrl+Space` if suggestions do not open automatically.

[VS Code Language Identifiers](https://code.visualstudio.com/docs/languages/identifiers)

## Dictionary data and licenses

The dictionary is based on [Tomoshi v2026-11-16](https://github.com/tomoshi-app/tomoshi-dict-data/releases/tag/v2026-11-16). The [complete JSON download](https://github.com/Itukas/japanese-word-hint/releases/download/v0.1.7/tomoshi-vscode-dictionary-v2026-11-16.zip) contains dictionary data for all 217,506 entries. The extension source is GPL-3.0-only, dictionary data is CC BY-SA 4.0, and example sentences come from Tatoeba under CC BY 2.0 France. See the [dictionary notices](dictionary/README.md) and [source code notices](THIRD_PARTY_NOTICES.md).

## Build locally

Install dependencies with Node.js 22 or later, then build the test dictionary from the extracted JSON.

~~~sh
npm ci
npm run build -- /path/to/tomoshi-vscode-dictionary.json
npm test
npm run package
~~~

The VSIX uses the same automatic dictionary downloads as the published lightweight package.


## Optional offline Korean dictionary

Enable `japaneseWordHint.koreanEnabled` (default: `false`). VS Code downloads
the separately published dictionary with SHA256 verification. After the download,
the extension can look up words offline. Turning Korean off cancels any active
download and releases its in-memory caches. Verified files remain available for
the next time you enable it.

Type a complete Hangul syllable for up to 20 suggestions by default, or hover
over a Korean headword for its pronunciation, part of speech, numbered senses,
translations and examples. The extension accepts composed or decomposed Hangul
and compatibility jamo. A trailing initial consonant can narrow an existing
Hangul prefix. **Show Full Entry** displays all available senses and homographs.

| Setting | Default | Purpose |
| --- | --- | --- |
| `japaneseWordHint.koreanMaxResults` | `20` | Limit Korean suggestions. |
| `japaneseWordHint.koreanRomajiEnabled` | `false` | Allow Roman-letter lookup from two letters. This uses approximate spellings derived from Hangul and recorded pronunciations. |
| `japaneseWordHint.koreanShowConjugations` | `true` | Show the forms recorded by the dictionary. Hover looks up headwords. |
| `japaneseWordHint.koreanMeaningLanguages` | `["ko", "zh", "ja", "en"]` | Choose the displayed languages and their order. |

[Data attribution and dictionary build](dictionary/KOREAN-NOTICE.md)
