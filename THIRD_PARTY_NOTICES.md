# Source code notices

The extension source is licensed under GPL-3.0-only. The context rules in
lib/context.js were adapted from the locally customized 0.4.1 installation
of English Word Hint by wushuaibuaa, under GPL-3.0. The upstream project is
https://github.com/wushuaibuaa/vsautocomplete-en-en. The Japanese edition
reimplements input, completion ranges, dictionary search and the display
of definitions for Japanese.

WanaKana (MIT, © 2013 WaniKani Community Github) converts alternate romaji
input during lookup and generates romanizations from JMdict readings during
the dictionary build. Its license is bundled with the dependency.

Japanese dictionary data bundled in the VSIX or distributed as JSON is licensed
under CC BY-SA 4.0. See dictionary/README.md and its upstream notices.

The extension uses yauzl (MIT) to read published dictionary data archives. Its license is bundled with the dependency.

## Optional English dictionary

The English importer accepts the letter shards produced by English Word Hint
0.4.1. Its [data source notice](https://github.com/wushuaibuaa/vsautocomplete-en-en/blob/master/DATA_SOURCE.md)
identifies the inherited definitions as Oxford dictionary content and states
that the upstream project's GPL licence covers code only. This project
distributes the importer and dictionary reader in the VSIX. The authorized
English dataset is distributed separately as release assets, with permission
reported by the project owner.
English Word Hint attributes its SUBTLEX-derived ranks to the
[subtlex-word-frequencies package](https://www.npmjs.com/package/subtlex-word-frequencies)
under ISC. For redistributable English datasets, follow the data owner's
terms and include applicable attribution with the assets.

## Optional Korean dictionary

Data adapted from the National Institute of Korean Language's Korean Basic
Dictionary and basickorean-vocab is distributed separately under CC BY-SA 2.0
Korea. See [Korean dictionary attribution and build instructions](dictionary/KOREAN-NOTICE.md).

## Regional English pronunciations

The bundled IPA files contain pronunciation-only data derived from
[ipa-dict at 972cd67](https://github.com/open-dict-data/ipa-dict/tree/972cd67dd5f96bc5660e28070cde26e3928abcd7).
BrE is based on [ipacards](https://github.com/melissaboiko/ipacards) by Melissa
Boiko (GPL-3.0). AmE is based on [cmudict-ipa](https://github.com/lingz/cmudict-ipa)
by Lingliang Zhang (MIT), with stress processing credited upstream to
[syllabify](https://github.com/kylebgorman/syllabify). The ipa-dict aggregation
is MIT. License texts are in dictionary/english-pronunciations.

The build selects only English dictionary headwords, retains pronunciation
variants and compresses each letter separately. Regenerate with
`node scripts/build-english-pronunciations.js <ipa-dict/data> <English manifest> <output directory>`.
The original data and the builder are available from the pinned source and
this repository respectively.
