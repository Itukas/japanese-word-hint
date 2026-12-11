'use strict';

const assert = require('node:assert/strict');
const { mkdtemp, rm, writeFile } = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { gzipSync } = require('node:zlib');
const { KoreanDictionary, koreanShard } = require('../lib/korean-dictionary');
const { koreanTarget, koreanPronunciationLabel, writeKoreanDetails } = require('../lib/korean-editor');
const { digest } = require('../lib/verified-dictionary');
const { adapt, romanize } = require('../scripts/build-korean-dictionary');

const rows = [{ i: 10, h: 2, p: '동사', pr: '가다', fm: ['가는'], snd: 'ignore', s: [
    { d: '움직이다', ex: ['학교에 가다.'] }, { d: '옮다' }
] }, { i: 11, h: 1, p: '동사', s: [{ d: '계속되다' }] }];
const translations = {
    zh: [[['去'], ['迁移']], [['继续']]],
    ja: [[['行く'], ['移る']], [['続く']]],
    en: [[['go', 'to move'], ['move']], [['continue']]]
};
const entries = adapt('가다', rows, translations);

async function fixture(t) {
    const source = await mkdtemp(path.join(os.tmpdir(), 'jwh-korean-'));
    t.after(() => rm(source, { recursive: true, force: true }));
    const specs = {
        [koreanShard('가')]: [...entries, { ...entries[0], id: 'ko:12', word: '가족' }],
        'r-g': [['gada', '가다']]
    };
    for (const [i, word] of [...'나라마바사아'].entries()) {
        specs[koreanShard(word)] = [{ ...entries[0], id: 'ko:' + (20 + i), word }];
    }
    const shards = {};
    for (const [name, rows] of Object.entries(specs)) {
        const bytes = gzipSync(JSON.stringify(rows));
        shards[name] = { size: bytes.length, sha256: digest(bytes) };
        await writeFile(path.join(source, name + '.json.gz'), bytes);
    }
    const manifest = Buffer.from(JSON.stringify({ schema: 1, version: 'ko-test', shards }));
    await writeFile(path.join(source, 'manifest.json'), manifest);
    const abort = new AbortController();
    const options = { source, manifestHash: digest(manifest), storage: source, signal: abort.signal };
    return { source, abort, options, dictionary: new KoreanDictionary(options) };
}

test('Korean import keeps aligned senses, homographs, examples and recorded forms', () => {
    assert.deepEqual(entries.map(entry => entry.id), ['ko:10', 'ko:11']);
    assert.deepEqual(entries[0].korean.senses[0], {
        meanings: { ko: ['움직이다'], zh: ['去'], ja: ['行く'], en: ['go', 'to move'] },
        examples: ['학교에 가다.']
    });
    assert.equal(entries[0].korean.senses[1].meanings.ja[0], '移る');
    assert.equal(entries[1].korean.senses[0].meanings.zh[0], '继续');
    assert.deepEqual(entries[0].korean.forms, ['가는']);
    assert.equal(entries[0].korean.snd, undefined);
    assert.throws(() => adapt('가다', rows, { ...translations, ja: [[]] }), /alignment mismatch/u);
    assert.equal(romanize('가다'), 'gada');
});

test('Korean input handles syllables, NFD, compatibility jamo and opt-in Roman letters', () => {
    assert.deepEqual(koreanTarget('日가', 2, true, false), { text: '가', start: 1, end: 2, roman: false });
    assert.equal(koreanTarget('ㄱ', 1, true, false), undefined);
    assert.equal(koreanTarget('가', 2, true, false).text, '가');
    assert.equal(koreanTarget('ㄱㅏ', 2, true, false).text, 'ㄱㅏ');
    assert.equal(koreanTarget('가ㄷ', 2, true, false).text, '가ㄷ');
    assert.equal(koreanTarget('gada', 4, true, false), undefined);
    assert.equal(koreanTarget('gada', 4, true, true).roman, true);
});

test('Korean lookup keeps homographs and uses bounded reusable caches', async t => {
    const { dictionary, abort } = await fixture(t);
    const prefix = await dictionary.search('가');
    assert.equal(prefix.length, 3);
    assert.equal(await dictionary.search('ㄱㅏ'), prefix);
    assert.equal((await dictionary.search('가다', true)).length, 2);
    assert.equal((await dictionary.search('가ㄷ')).length, 2);
    assert.deepEqual(await dictionary.search('가는', true), []);
    assert.deepEqual(await dictionary.search('ga'), []);
    assert.equal((await dictionary.search('ｇａ', false, true, 1)).length, 2);
    assert.equal((await dictionary.search('gada', true, true)).length, 2);
    for (const word of '나라마바사아') await dictionary.search(word);
    assert.equal(dictionary.shards.size, 5);
    assert.equal(dictionary.shards.has(koreanShard('가')), false);
    assert.equal(dictionary.results.size, 1);
    abort.abort();
    assert.equal(dictionary.shards.size, 0);
    assert.equal(dictionary.results.size, 0);
    assert.equal(dictionary.assets, undefined);
    await assert.rejects(dictionary.search('가'), { name: 'AbortError' });
});

test('Korean dictionary verifies pinned manifests and compressed shards', async t => {
    const { source, options, dictionary } = await fixture(t);
    await assert.rejects(new KoreanDictionary({ ...options, manifestHash: '0'.repeat(64) }).prepare(), /manifest failed SHA256/u);
    await writeFile(path.join(source, koreanShard('가') + '.json.gz'), gzipSync('[]'));
    await assert.rejects(dictionary.search('가'), /size or SHA256/u);
});

test('Korean hover respects configured languages and dictionary-form visibility', () => {
    const parts = [];
    const markdown = { appendMarkdown: text => parts.push(text), appendText: text => parts.push(text) };
    writeKoreanDetails(markdown, entries[0], { koreanMeanings: ['ja', 'en'], koreanShowConjugations: true }, 1, true, text => text);
    const result = parts.join('');
    assert.match(result, /JA.*行く[\s\S]*EN.*go/u);
    assert.match(result, /학교에 가다/u);
    assert.match(result, /가는/u);
    assert.match(result, /CC BY-SA 2.0 KR/u);
    assert.doesNotMatch(result, /움직이다|迁移/u);
    parts.length = 0;
    writeKoreanDetails(markdown, entries[0], { koreanMeanings: [], koreanShowConjugations: false }, Infinity, false, text => text);
    assert.doesNotMatch(parts.join(''), /가는|Examples|JA/u);
});

test('Korean pronunciation labels transcribe the recorded pronunciation for completion and hover', () => {
    assert.equal(koreanPronunciationLabel('가치'), '가치 · gachi');
    assert.equal(koreanPronunciationLabel('학꾜'), '학꾜 · hakkkyo');
    assert.equal(koreanPronunciationLabel('익따'), '익따 · iktta');
    assert.equal(koreanPronunciationLabel('한ː국'), '한ː국 · hanguk');
    assert.equal(koreanPronunciationLabel('가:다'), '가:다 · gada');
    assert.equal(koreanPronunciationLabel('되다 / 뒈다'), '되다 / 뒈다 · doeda / dweda');
    assert.equal(koreanPronunciationLabel('ㅏ'), 'ㅏ · a');
    assert.equal(koreanPronunciationLabel('變異'), '變異');
    assert.equal(koreanPronunciationLabel(undefined), undefined);

    const pieces = [];
    const markdown = { appendMarkdown: text => pieces.push(text), appendText: text => pieces.push(text) };
    const entry = { ...entries[0], word: '같이', korean: { ...entries[0].korean, pronunciation: '가치', pos: '부사' } };
    writeKoreanDetails(markdown, entry, { koreanMeanings: ['en'] }, 1, false, text => text);
    assert.match(pieces.join(''), /가치 · gachi · 부사/u);
});
