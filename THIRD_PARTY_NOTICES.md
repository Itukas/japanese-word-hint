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
distributes the importer and dictionary reader. The source English entries
and derived English shards are excluded from the repository and VSIX.
English Word Hint attributes its SUBTLEX-derived ranks to the
[subtlex-word-frequencies package](https://www.npmjs.com/package/subtlex-word-frequencies)
under ISC. For redistributable English datasets, follow the data owner's
terms and include applicable attribution with the assets.
