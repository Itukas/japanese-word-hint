'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { Dictionary, lookupKey } = require('../lib/dictionary');
const { completionPrefixes, lookupTargets } = require('../lib/input');
const { shouldSuppress } = require('../lib/context');

const dictionary = new Dictionary(path.join(__dirname, '../dictionary/runtime'));
const options = { romajiEnabled: true, minPrefixLength: 2 };

test('find 食べる in roman letters, kana and kanji', async () => {
    for (const [term, exact] of [
        ['TABERU', true], ['ｔａｂｅｒｕ', true], ['tab', false], ['たべ', false], ['タベル', true], ['食べ', false]
    ]) {
        const entries = (await dictionary.search(term, exact)).map(result => result.entry);
        const entry = entries.find(item => item.word === '食べる');
        assert.ok(entry, term);
        assert.equal(entry.reading, 'たべる');
        assert.equal(entry.romaji, 'taberu');
        for (const field of ['pos', 'meaning_jp', 'meaning_en', 'meaning_zh']) assert.ok(entry[field].length);
    }
});

test('lookup alternate spellings without offering them as the primary insertion', async () => {
    const matches = await dictionary.search('喰べる', true);
    assert.ok(matches.some(({ entry }) => entry.word === '食べる' && entry.search_only.includes('喰べる')));
    assert.equal(lookupKey('ｶﾀｶﾅ'), 'かたかな');
});

test('avoid replacing the entire Japanese clause when a suffix matches', () => {
    const line = '前: 私はたべ';
    assert.deepEqual(completionPrefixes(line, line.length, options), ['私はたべ', 'はたべ', 'たべ']);
    assert.deepEqual(lookupTargets('私は食べる。', 3, true).map(item => item.text), ['私は食べる', '食べる']);
    assert.deepEqual(completionPrefixes('taberu', 6, { ...options, romajiEnabled: false }), []);
    assert.deepEqual(completionPrefixes('t', 1, options), []);
});

test('keep the local context exclusions', () => {
    const inlineCode = String.fromCharCode(96) + 'taberu' + String.fromCharCode(96);
    assert.ok(shouldSuppress({ lineText: inlineCode, character: 7, languageId: 'markdown' }));
    assert.ok(shouldSuppress({ lineText: '$taberu$', character: 7, languageId: 'latex' }));
    assert.ok(shouldSuppress({ lineText: 'https://example.org/たべる', character: 21, languageId: 'plaintext' }));
    assert.ok(!shouldSuppress({ lineText: 'taberu', character: 6, languageId: 'markdown' }));
});

test('accept alternate romaji spellings for the same reading', async () => {
    const words = new Map([
        ['達者', ['tassha', 'tassya', 'tasshya', 'ＴＡＳＳＹＡ']],
        ['抹茶', ['matcha', 'maccha', 'mattya']],
        ['富士山', ['fujisan', 'huzisan']],
    ]);
    for (const [word, spellings] of words) {
        let id;
        for (const spelling of spellings) {
            const hits = (await dictionary.search(spelling, true)).filter(({ entry }) => entry.word === word);
            assert.equal(hits.length, 1, spelling);
            id ??= hits[0].entry.id;
            assert.equal(hits[0].entry.id, id, spelling);
        }
    }
    for (const prefix of ['tassy', 'tasshy']) {
        assert.ok((await dictionary.search(prefix)).some(({ entry }) => entry.word === '達者'), prefix);
        assert.ok(!(await dictionary.search(prefix, true)).some(({ entry }) => entry.word === '達者'), prefix);
    }
});

test('index the standalone wave-dash entry in the offline dictionary', async () => {
    const hits = await dictionary.search('〜', true);
    assert.ok(hits.some(({ entry }) => entry.id === '2859770' && entry.word === '〜'));
});

test('display Japanese labels for regular, irregular, and classical parts of speech', () => {
    const { japanesePos } = require('../lib/part-of-speech');
    assert.equal(japanesePos('Ichidan verb'), '一段動詞');
    assert.equal(japanesePos("Godan verb with 'ru' ending"), 'ラ行五段動詞');
    assert.equal(japanesePos('adjective (keiyoushi)'), '形容詞');
    assert.equal(japanesePos('intransitive verb'), '自動詞');
    assert.equal(japanesePos('transitive verb'), '他動詞');
    assert.equal(japanesePos("Nidan verb (lower class) with 'ku' ending (archaic)"), 'カ行下二段動詞（文語）');
    assert.equal(japanesePos("Godan verb with 'u' ending (special class)"), 'ワ行五段動詞（特殊活用）');
});
