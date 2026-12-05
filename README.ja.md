# Japanese Word Hint

[English](README.md) · [简体中文](README.zh-CN.md) · 日本語

VS Code で日本語と英語の入力補完や辞書検索ができます。辞書の取得後は、Markdown、プレーンテキスト、LaTeX でオフラインでも使えます。

- **日本語** · かな・漢字・ローマ字で検索し、読み、アクセント、語義、例文、活用を確認できます。
- **英語** · ユーザー設定で `japaneseWordHint.englishEnabled` をオンにして、`hell` から `hello` を補完できます。候補の右側に発音記号が表示され、ホバーで語義や用法を確認できます。初回は 37,903 語（約 8.2 MB）をまとめて取得します。

## 活用例

- **仕事の合間の単語学習** · Markdown のメモに日本語や英語の単語を数語ずつ書き留める。
- **二言語のメモや下書き** · 議事録、技術文書、メールを作成しながら単語を確認する。
- **語学の練習** · 入力しながら日本語のアクセントや活用、英語の発音記号や用法を調べる。

### ホバーで単語を調べる

**以下の 3 枚は、単語やローマ字にマウスカーソルを合わせるだけで語義が表示される例です。** 英語の辞書項目では、番号付きの語義や用例を区切って表示します。日本語の例文には、同じ行の先頭に太字の **例文** を表示します。

**英語 · `keep`**

![英語 · keep](images/hover-english-keep.png)

**日本語 · `kaihou` → 開放**

![日本語 · kaihou → 開放](images/hover-japanese-kaihou.png)

**日本語 · 躊躇う**

![日本語 · 躊躇う](images/hover-japanese-tamerau.png)

## インストールと初回起動

[GitHub Releases](https://github.com/Itukas/japanese-word-hint/releases/latest) から VSIX をダウンロードし、VS Code のコマンドパレットで **Extensions: Install from VSIX...** を実行します。軽量版は初回の有効化時に、GitHub から辞書（約 84 MB、217,506 項目）をダウンロードして検証します。保存後はオフラインで補完や検索ができます。

Markdown、LaTeX、プレーンテキストで taberu、たべ、食べを入力すると「食べる」を補完できます。tassha、tassya、tasshya はいずれも「達者」に対応します。Tab または Enter で候補を確定し、Ctrl+Space で候補一覧を開けます。単語にカーソルを合わせると語義を確認でき、右クリックメニューでは辞書項目の全表示、ユーザー辞書への追加、単語の非表示ができます。

## オプションの英語辞書

VS Code のユーザー設定で英語辞書を有効にすると、[英語辞書のリリース](https://github.com/Itukas/japanese-word-hint/releases/tag/english-dictionary-v2026-12-04)から英語辞書全体（約 8.2 MB）をまとめてダウンロードします。別のローカル辞書も以下の手順で作成できます。

### 手元の英語辞書を使う

インストール済みの English Word Hint 0.4.1 の `hint_data` フォルダーにある a–z JSON から辞書を作成します。

~~~sh
npm ci
npm run build:english -- "/path/to/hint_data" "/path/to/new/english-dictionary" english-word-hint-0.4.1
~~~

VS Code のユーザー設定で `japaneseWordHint.englishDictionarySource` に出力フォルダーの絶対パスを指定し、`japaneseWordHint.englishEnabled` をオンにします。プレーンテキストで英単語の先頭を入力するか、単語の上にカーソルを置いてください。補完で挿入されるのは見出し語で、発音記号がある場合は候補の右側に表示されます。検索では元の定義と用例を表示し、大文字と小文字が一致する見出し語を優先します。日英の辞書は併用でき、言語 ID、最小文字数、補完とホバーの設定は共通です。

| 英語辞書の設定 | 既定値 | 内容 |
| --- | --- | --- |
| `japaneseWordHint.englishEnabled` | `false` | 検索と辞書全体のダウンロードを有効にします。オフにするとダウンロードを中止してメモリキャッシュを解放します。検証済みファイルは再利用できます。 |
| `japaneseWordHint.englishMaxResults` | `20` | 英語の候補数の上限。1～1,000 件。 |
| `japaneseWordHint.englishShowPhonetics` | `true` | 発音記号がある場合は候補の右側に表示します。 |
| `japaneseWordHint.englishDictionarySource` | GitHub リリースのマニフェスト | ローカルフォルダーの絶対パス、または再配布許諾済みのマニフェストの HTTPS URL。 |
| `japaneseWordHint.englishManifestSha256` | 公開マニフェストの SHA256 | ビルド時に表示されるマニフェストの SHA256。HTTPS の場合は必須です。 |

再配布可能な辞書は、`manifest.json` と a–z の GZIP ファイルをまとめてバージョン付きの独立した Release に配置できます。一つの進捗通知ですべての未取得ファイルをダウンロードし、サイズと SHA256 を検証してオフラインで再利用します。ダウンロードを中止した場合は英語設定をオフにしてからオンにすると再試行できます。既定の英語辞書は再配布許諾を得たデータを別のリリースで公開しています。[英語辞書の出典とライセンス](THIRD_PARTY_NOTICES.md#optional-english-dictionary)を参照してください。

## 設定

VS Code の設定画面で **Japanese Word Hint** を検索してください。コマンドパレットの **Preferences: Open User Settings (JSON)** から JSON でも編集できます。プロジェクトごとの設定には .vscode/settings.json を使います。

| 設定 | 既定値 | 内容 |
| --- | --- | --- |
| `japaneseWordHint.enabled` | `true` | 日本語の補完、ホバー検索、右クリックメニューを有効にします。 |
| `japaneseWordHint.completionEnabled` | `true` | 辞書の補完を有効にします。 |
| `japaneseWordHint.hoverEnabled` | `true` | ホバーで語義を表示します。辞書項目の全表示は別途実行できます。 |
| `japaneseWordHint.romajiEnabled` | `true` | ローマ字で補完や検索を行います。オフでも、かなと漢字は使えます。 |
| `japaneseWordHint.languages` | `["markdown", "latex", "plaintext"]` | 補完・ホバー・メニューを有効にする VS Code の言語 ID です。Java などを追加する場合は、使う言語をすべて指定します。 |
| `japaneseWordHint.minPrefixLength` | `2` | 補完に必要な最小文字数（1～10）。手動で補完を開く場合にも適用されます。 |
| `japaneseWordHint.maxResults` | `100` | 一度に表示する日本語補完候補の上限（1～1,000）。 |
| `japaneseWordHint.meaningLanguages` | `["jp", "zh", "en"]` | 語義の言語と表示順を指定します。jp は日本語（JP）、zh は簡体字中国語（CN）、en は英語（EN）です。空の配列では語義と例文を表示しません。 |
| `japaneseWordHint.completionMeaningLimit` | `1` | 補完詳細に表示する言語ごとの語義の上限。0 ですべて表示します。 |
| `japaneseWordHint.hoverMeaningLimit` | `6` | ホバーに表示する言語ごとの語義の上限。0 ですべて表示します。辞書項目の全表示では選んだ言語の全語義が表示されます。 |
| `japaneseWordHint.showConjugations` | `false` | 対象の動詞と形容詞について「辞書形」「使役形」などの活用を表示します。 |
| `japaneseWordHint.userWords` | `[]` | 辞書の候補より先に表示する、ユーザー辞書の単語。 |
| `japaneseWordHint.ignoredWords` | `[]` | 補完・ホバー・辞書検索で非表示にする単語。候補に表示される表記を指定すると、別の入力方法でも非表示になります。 |

語義の言語は VS Code の表示言語とは独立しています。

~~~json
{
  "japaneseWordHint.meaningLanguages": ["jp", "zh", "en"],
  "japaneseWordHint.completionMeaningLimit": 2,
  "japaneseWordHint.hoverMeaningLimit": 0,
  "japaneseWordHint.showConjugations": true
}
~~~

### ファイルの種類と言語 ID

日本語と英語の補完、ホバー検索、右クリックメニューに共通の設定です。英語辞書は別途有効にします。

対象はエディターの言語モードで判定します。VS Code のステータスバーまたはコマンドパレットの **Change Language Mode** で確認できます。登録済みの言語 ID を指定できます。たとえば `.tsx` は `typescriptreact` です。言語モードが見つからない場合は、そのモードを提供する拡張機能をインストールしてください。

| ファイルの種類 | 言語 ID |
| --- | --- |
| 既定で有効 | `markdown`, `latex`, `plaintext` |
| よく使われる追加例 | `java`, `python`, `javascript`, `javascriptreact`, `typescript`, `typescriptreact`, `c`, `cpp`, `csharp`, `go`, `rust`, `sql`, `html`, `json`, `jsonc`, `yaml` |

配列は既定の一覧を置き換えます。既定の言語を残して Java と Python を追加するには、ユーザー設定またはワークスペース設定に次のように記述します。

~~~json
{
  "japaneseWordHint.languages": ["markdown", "latex", "plaintext", "java", "python"]
}
~~~

空の配列 `[]` を指定すると、これらの機能が無効になります。候補が自動で出ない場合は `Ctrl+Space` で表示できます。

[VS Code Language Identifiers](https://code.visualstudio.com/docs/languages/identifiers)

## 辞書データとライセンス

辞書は [Tomoshi v2026-11-16](https://github.com/tomoshi-app/tomoshi-dict-data/releases/tag/v2026-11-16) をもとにしています。[辞書 JSON 一式](https://github.com/Itukas/japanese-word-hint/releases/download/v0.1.7/tomoshi-vscode-dictionary-v2026-11-16.zip)では、語義を収録しています。拡張機能のソースコードは GPL-3.0-only、辞書データは CC BY-SA 4.0、Tatoeba の例文は CC BY 2.0 France です。[辞書の出典](dictionary/README.md)と[ソースコードの告知](THIRD_PARTY_NOTICES.md)をご覧ください。
