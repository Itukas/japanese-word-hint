# Japanese Word Hint

[English](README.md) · [简体中文](README.zh-CN.md) · 日本語

VS Code で日本語の単語を補完する拡張機能です。かな・漢字・ローマ字で検索し、読み・語義・例文を確認できます。画面の文言は VS Code の表示言語に従い、日本語、簡体字中国語、繁体字中国語に対応しています。既定の表示言語は英語です。品詞は「一段動詞」「ラ行五段動詞」「形容詞」など、日本語で表示します。

## インストールと初回起動

[GitHub Releases](https://github.com/Itukas/japanese-word-hint/releases/latest) から VSIX をダウンロードし、VS Code のコマンドパレットで **Extensions: Install from VSIX...** を実行します。軽量版は初回の有効化時に、GitHub から辞書（約 84 MB、217,506 項目）をダウンロードして検証します。保存後はオフラインで補完や検索ができます。

Markdown、LaTeX、プレーンテキストで taberu、たべ、食べを入力すると「食べる」を補完できます。tassha、tassya、tasshya はいずれも「達者」に対応します。Tab または Enter で候補を確定し、Ctrl+Space で候補一覧を開けます。単語にカーソルを合わせると語義を確認でき、右クリックメニューでは辞書項目の全表示、ユーザー辞書への追加、単語の非表示ができます。

## 設定

VS Code の設定画面で **Japanese Word Hint** を検索してください。コマンドパレットの **Preferences: Open User Settings (JSON)** から JSON でも編集できます。プロジェクトごとの設定には .vscode/settings.json を使います。

| 設定 | 既定値 | 内容 |
| --- | --- | --- |
| `japaneseWordHint.enabled` | `true` | 日本語の補完、ホバー検索、右クリックメニューを有効にします。 |
| `japaneseWordHint.completionEnabled` | `true` | 日本語の補完を有効にします。 |
| `japaneseWordHint.hoverEnabled` | `true` | ホバーで語義を表示します。辞書項目の全表示は別途実行できます。 |
| `japaneseWordHint.romajiEnabled` | `true` | ローマ字で補完や検索を行います。オフでも、かなと漢字は使えます。 |
| `japaneseWordHint.languages` | `["markdown", "latex", "plaintext"]` | 補完・ホバー・メニューを有効にする VS Code の言語 ID です。Java などを追加する場合は、使う言語をすべて指定します。 |
| `japaneseWordHint.minPrefixLength` | `2` | 補完に必要な最小文字数（1～10）。手動で補完を開く場合にも適用されます。 |
| `japaneseWordHint.maxResults` | `100` | 一度に表示する日本語補完候補の上限（1～1,000）。 |
| `japaneseWordHint.meaningLanguages` | `["jp", "zh", "en"]` | 語義の言語と表示順を指定します。jp は日本語（JP）、zh は簡体字中国語（CN）、zh-tw は繁体字中国語（TW）、en は英語（EN）です。空の配列では語義と例文を表示しません。 |
| `japaneseWordHint.completionMeaningLimit` | `1` | 補完詳細に表示する言語ごとの語義の上限。0 ですべて表示します。 |
| `japaneseWordHint.hoverMeaningLimit` | `6` | ホバーに表示する言語ごとの語義の上限。0 ですべて表示します。辞書項目の全表示では選んだ言語の全語義が表示されます。 |
| `japaneseWordHint.showConjugations` | `false` | 対象の動詞と形容詞について「辞書形」「使役形」などの活用を表示します。 |
| `japaneseWordHint.userWords` | `[]` | 辞書の候補より先に表示する、ユーザー辞書の単語。 |
| `japaneseWordHint.ignoredWords` | `[]` | 補完・ホバー・辞書検索で非表示にする単語。候補に表示される表記を指定すると、別の入力方法でも非表示になります。 |

zh-tw を初めて選ぶと、繁体字中国語の語義データ（約 31 MB）がダウンロードされ、保存されます。ダウンロード中も、ほかの言語の語義を使えます。中断した場合は **Japanese Word Hint: オフライン辞書をダウンロード** を実行してください。語義の言語は VS Code の表示言語とは独立しています。

~~~json
{
  "japaneseWordHint.meaningLanguages": ["jp", "zh-tw", "en"],
  "japaneseWordHint.completionMeaningLimit": 2,
  "japaneseWordHint.hoverMeaningLimit": 0,
  "japaneseWordHint.showConjugations": true
}
~~~

## 辞書データとライセンス

辞書は [Tomoshi v2026-11-16](https://github.com/tomoshi-app/tomoshi-dict-data/releases/tag/v2026-11-16) をもとにしています。[辞書 JSON 一式](https://github.com/Itukas/japanese-word-hint/releases/download/v0.1.7/tomoshi-vscode-dictionary-v2026-11-16.zip)では、日本語・簡体字中国語・繁体字中国語・英語の語義を収録しています。拡張機能のソースコードは GPL-3.0-only、辞書データは CC BY-SA 4.0、Tatoeba の例文は CC BY 2.0 France です。[辞書の出典](dictionary/README.md)と[ソースコードの告知](THIRD_PARTY_NOTICES.md)をご覧ください。
