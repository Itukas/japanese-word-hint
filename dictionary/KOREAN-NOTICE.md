# Korean dictionary data

The National Institute of Korean Language (국립국어원) publishes the
[Korean Basic Dictionary (한국어기초사전)](https://krdict.korean.go.kr/).
This extension adapts the
[basickorean-vocab text shards](https://github.com/basickorean/basickorean-vocab/tree/01516acf2c5c9796e3ccfe2b89b1d75a7536b5a1)
under the [Creative Commons Attribution-ShareAlike 2.0 Korea license](https://creativecommons.org/licenses/by-sa/2.0/kr/legalcode).
See the [original copyright policy](https://krdict.korean.go.kr/kor/openApi/openApiRegister)
and [upstream data license](https://github.com/basickorean/basickorean-vocab/blob/01516acf2c5c9796e3ccfe2b89b1d75a7536b5a1/LICENSE).

The adaptation preserves each source entry ID, homograph number and the order of
its senses. It aligns Korean, Chinese, Japanese and English text with recorded
pronunciation, parts of speech, examples and recorded forms. It omits audio,
audio links and multimedia, groups text into GZIP shards and adds separate
Roman-letter indexes of headword references.

## Build the standalone dictionary

Use Node.js 22 and Git. Run these commands from the extension checkout.

```sh
git clone https://github.com/basickorean/basickorean-vocab.git ../basickorean-vocab
git -C ../basickorean-vocab checkout 01516acf2c5c9796e3ccfe2b89b1d75a7536b5a1
npm ci
npm run build:korean -- ../basickorean-vocab ../korean-dictionary-v1 korean-dictionary-v1
```

The release tag `korean-dictionary-v1` uses the contents of that directory as
separate assets. Include `NOTICE.md` and `LICENSE.txt` with the manifest and
every compressed shard. The builder prints the SHA256 for the manifest pinned
in `extension.js`; the manifest pins each compressed shard. Keep the dictionary
files out of the repository and VSIX.

For local development before a release, set `JAPANESE_WORD_HINT_KOREAN_SOURCE`
to the absolute path of the generated directory before launching a new VS Code
process. The local manifest and shards pass the same SHA256 checks. To test
installation, the variable also accepts an HTTPS URL of a copy of the pinned
manifest with the shards beside it.
