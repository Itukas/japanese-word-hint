# Japanese Word Hint

<img src="images/japanese-word-hint.png" alt="Japanese Word Hint の三言語補完アイコン" width="112" height="112" />

[English](README.md) · [简体中文](README.zh-CN.md) · 日本語

VS Code で日本語・英語・韓国語の入力補完と辞書検索ができます。辞書の取得後は、Markdown、プレーンテキスト、LaTeX でオフラインでも使えます。

- **日本語**はかな・漢字・ローマ字で補完できます。読み、アクセント、品詞、日・中・英の語義、例文、設定で有効にした活用形を確認できます。
- **英語**は `hell` から `hello` を補完でき、発音記号、語義、用法を確認できます。一部の変化形はホバーで原形を引けます（`kept` → `keep`）。`japaneseWordHint.englishEnabled` を有効にすると辞書を取得します。
- **韓国語**はハングル 1 音節から補完できます。ホバーで発音、品詞、韓・中・日・英の語義、例文、辞書に収録された活用形を確認できます。`japaneseWordHint.koreanEnabled` を有効にすると辞書を取得します。ローマ字検索は個別に設定でき、既定では無効です。
- **辞書項目全体とユーザー辞書**は右クリックメニューから利用できます。辞書項目の表示、単語の追加、不要な単語の非表示が可能です。入力に一致するユーザー辞書の単語は、日本語の補完候補で優先表示されます。
- **表示設定**では補完候補数を言語別に変更できます。既定は各 20 件です。日本語と韓国語の語義の表示言語・順序、語義の件数、補完とホバーの切り替え、対象の言語モードも設定できます。

## 活用例

- **仕事の合間の単語学習** · Markdown のメモに日本語や英語の単語を数語ずつ書き留める。
- **二言語のメモや下書き** · 議事録、技術文書、メールを作成しながら単語を確認する。
- **語学の練習** · 入力しながら日本語のアクセントや活用、英語の発音記号や用法を調べる。

### ホバーで単語を調べる

**以下の画像は、単語やローマ字にマウスカーソルを合わせるだけで語義が表示される例です。** 英語の辞書項目では、番号付きの語義や用例を区切って表示します。日本語の例文には、同じ行の先頭に太字の **例文** を表示します。

**英語 · `keep`**

![英語 · keep](images/hover-english-keep.png)

**日本語 · `kaihou` → 開放**

![日本語 · kaihou → 開放](images/hover-japanese-kaihou.png)

**日本語 · 躊躇う**

![日本語 · 躊躇う](images/hover-japanese-tamerau.png)

**韓国語 · `가다`（行く）**

![Korean hover example for 가다](images/hover-korean-gada.png)

## インストールと初回起動

[GitHub Releases](https://github.com/Itukas/japanese-word-hint/releases/latest) から VSIX をダウンロードし、VS Code のコマンドパレットで **Extensions: Install from VSIX...** を実行します。軽量版は初回の有効化時に、GitHub から辞書（約 84 MB、217,506 項目）をダウンロードして検証します。保存後はオフラインで補完や検索ができます。

Markdown、LaTeX、プレーンテキストで taberu、たべ、食べを入力すると「食べる」を補完できます。tassha、tassya、tasshya はいずれも「達者」に対応します。Tab または Enter で候補を確定し、Ctrl+Space で候補一覧を開けます。単語にカーソルを合わせると語義を確認でき、右クリックメニューでは辞書項目の全表示、ユーザー辞書への追加、単語の非表示ができます。

## オフライン辞書の検索フロー

```mermaid
flowchart TD
    A["既存の .json.gz 辞書シャード"] --> B["セッション内の初回アクセス"]
    B --> C["JSON を展開してバイナリ索引を作成"]
    C --> D["ソート済み検索キーと候補の多い接頭辞の上位 20 件"]
    C --> E["一時ファイルに保存した圧縮済み語義ブロック"]
    F["接頭辞検索"] --> D
    D --> G["元の順序で候補を返し、除外後に補充"]
    G -->|補完候補を選択| H["補完候補の選択またはホバーでの完全一致"]
    D -->|ホバーで完全一致検索| H
    H --> I["必要な語義ブロックを位置指定で読み込み、展開"]
    E --> I
```

既存の日本語・英語・韓国語辞書は元の場所から読み込みます。生成した索引は同じ VS Code セッション内で再利用し、一時ファイルは通常終了時に削除します。各シャードの初回アクセス時に変換を行い、補完の詳細は候補を選択したときに読み込みます。

## オプションの英語辞書

英語の発音記号は、データがある場合に **BrE**（イギリス英語）と **AmE**（アメリカ英語）を表示します。片方だけある場合はその発音を、両方がない場合は元の辞書の発音を表示します。

VS Code のユーザー設定で英語辞書を有効にすると、[英語辞書のリリース](https://github.com/Itukas/japanese-word-hint/releases/tag/english-dictionary-v2026-12-04)から英語辞書全体（約 8.2 MB）をまとめてダウンロードします。

ホバーでは入力された単語を先に検索します。辞書にない場合は、語形索引に収録されている `children → child` や `swimming → swim` などの見出し語を表示します。

| 英語辞書の設定 | 既定値 | 内容 |
| --- | --- | --- |
| `japaneseWordHint.englishEnabled` | `false` | 検索と辞書全体のダウンロードを有効にします。オフにするとダウンロードを中止してメモリキャッシュを解放します。検証済みファイルは再利用できます。 |
| `japaneseWordHint.englishMaxResults` | `20` | 英語の候補数の上限。1～1,000 件。 |
| `japaneseWordHint.englishShowPhonetics` | `true` | 発音記号がある場合は候補の右側に表示します。 |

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
| `japaneseWordHint.maxResults` | `20` | 一度に表示する日本語補完候補の上限（1～1,000）。 |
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

## オプションの韓国語オフライン辞書

`japaneseWordHint.koreanEnabled`（既定は無効）を有効にすると、辞書データを別途ダウンロードして SHA256 で検証します。ダウンロード後はオフラインで検索できます。無効化するとダウンロードを中止し、メモリ上のキャッシュを解放します。検証済みファイルは再利用できます。

ハングル 1 音節から補完でき、既定では最大 20 件です。合成済み・分解済みのハングルと互換字母に対応します。完全な音節の後ろに初声を入力すると候補を絞れます。ホバーで発音、品詞、韓・中・日・英の語義、例文を確認できます。右クリックメニューから辞書項目全体を開くと、すべての語義と同綴異義語を確認できます。

| 設定 | 既定値 | 内容 |
| --- | --- | --- |
| `japaneseWordHint.koreanMaxResults` | `20` | 韓国語の候補数の上限。 |
| `japaneseWordHint.koreanRomajiEnabled` | `false` | ローマ字 2 文字から検索します。ハングルの綴りと辞書の発音を基にした近似表記を使います。 |
| `japaneseWordHint.koreanShowConjugations` | `true` | 辞書に収録されている活用形を表示します。ホバーでは見出し語を検索します。 |
| `japaneseWordHint.koreanMeaningLanguages` | `["ko", "zh", "ja", "en"]` | 語義の表示言語と順序を指定します。 |

[データの出典と辞書のビルド方法](dictionary/KOREAN-NOTICE.md)
