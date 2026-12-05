# Japanese Word Hint

English · [简体中文](README.zh-CN.md) · [日本語](README.ja.md)

Japanese and English word completion and dictionary lookup in VS Code. Both dictionaries work offline after setup, including in Markdown, plain text, and LaTeX.

- **Japanese** · Type kana, kanji, or romaji. Check readings, pitch accent, definitions, examples, and optional conjugations.
- **English** · Enable `japaneseWordHint.englishEnabled` in User Settings, then try `hell` → `hello`. Available phonetics appear beside the suggestion, and hovering shows definitions and usage. The 37,903-entry dictionary downloads once (about 8.2 MB).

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

## Installation and first launch

Download the VSIX from [GitHub Releases](https://github.com/Itukas/japanese-word-hint/releases/latest), then run **Extensions: Install from VSIX...** in the VS Code Command Palette. When first enabled, the lightweight extension downloads and verifies the offline dictionary from GitHub (about 84 MB, 217,506 entries). Completion and lookup work offline once it has been cached.

In a Markdown, LaTeX, or plain text file, try taberu, たべ, or 食べ for 食べる. Tassha, tassya, and tasshya can all find 達者. Accept a suggestion with Tab or Enter, or press Ctrl+Space to open the list. Hover to see definitions, or use the editor context menu to show the full entry, add a personal word, or ignore a word.

## Optional English dictionary

Check **English Enabled** in VS Code User Settings. Enabling it downloads the complete English dictionary (about 8.2 MB) from the [English dictionary release](https://github.com/Itukas/japanese-word-hint/releases/tag/english-dictionary-v2026-12-04). To use a different local dictionary, build it as follows.

### Use your own English dictionary

Build a local dictionary from the installed English Word Hint 0.4.1 extension's a–z files.

~~~sh
npm ci
npm run build:english -- "/path/to/hint_data" "/path/to/new/english-dictionary" english-word-hint-0.4.1
~~~

In VS Code User Settings, set `japaneseWordHint.englishDictionarySource` to the output folder's absolute path and check **English Enabled**. Try an English prefix in plain text or hover over a complete word. English and Japanese can run together. Completion inserts the headword and shows available phonetics beside it. Lookup keeps the original definitions and usage, with exact casing preferred among homographs. Both dictionaries share the language list, minimum prefix and completion and hover switches.

| English setting | Default | Details |
| --- | --- | --- |
| `japaneseWordHint.englishEnabled` | `false` | Enables English lookup and downloads the complete dictionary. Disabling it cancels downloads and releases the in-memory cache. Verified files stay available for reuse. |
| `japaneseWordHint.englishMaxResults` | `20` | Maximum English suggestions per request, 1–1,000. |
| `japaneseWordHint.englishShowPhonetics` | `true` | Show available phonetics beside suggestions. |
| `japaneseWordHint.englishDictionarySource` | GitHub release manifest | Absolute local build folder or HTTPS URL of an authorized English manifest. |
| `japaneseWordHint.englishManifestSha256` | Published manifest SHA256 | SHA256 printed by the build, required for HTTPS. |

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
| `japaneseWordHint.maxResults` | `100` | Maximum number of Japanese suggestions per request, 1–1,000. |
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

