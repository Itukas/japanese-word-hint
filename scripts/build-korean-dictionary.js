'use strict';

const { execFileSync } = require('node:child_process');
const { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const { compareWords } = require('../lib/dictionary');
const { KOREAN_LANGUAGES, koreanKey, koreanShard } = require('../lib/korean-dictionary');
const { VERSION, digest } = require('../lib/verified-dictionary');

const SOURCE = 'https://github.com/basickorean/basickorean-vocab';
const LICENSE = 'CC BY-SA 2.0 KR';
const LEVELS = { 초급: 1, 중급: 2, 고급: 3 };
const INITIAL = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
const MEDIAL = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
const FINAL = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];

function romanize(text) {
    if (!/^[가-힣]+$/u.test(text)) return undefined;
    return [...text].map(char => {
        const code = char.charCodeAt(0) - 0xac00;
        return INITIAL[Math.floor(code / 588)] + MEDIAL[Math.floor(code / 28) % 21] + FINAL[code % 28];
    }).join('');
}

function adapt(word, rows, translations) {
    for (const language of KOREAN_LANGUAGES.slice(1)) {
        const aligned = translations[language];
        if (aligned?.length !== rows.length || !rows.every((row, index) => aligned[index]?.length === row.s.length)) {
            throw new Error('Translation alignment mismatch for ' + word + ' (' + language + ')');
        }
    }
    return rows.map((row, index) => ({
        id: 'ko:' + row.i,
        word: word.trim(),
        rank: LEVELS[row.lvk],
        korean: {
            homograph: row.h || undefined,
            pronunciation: row.pr,
            pos: row.p || row.u,
            forms: row.fm,
            senses: row.s.map((sense, order) => ({
                meanings: {
                    ko: [sense.d],
                    ...Object.fromEntries(KOREAN_LANGUAGES.slice(1).map(language =>
                        [language, translations[language][index][order]]))
                },
                examples: sense.ex
            }))
        }
    }));
}

function readJson(...file) {
    return JSON.parse(readFileSync(path.join(...file), 'utf8'));
}

function build(source, destination, version) {
    if (!source || !destination || !version || !VERSION.test(version)) {
        throw new Error('Usage: npm run build:korean -- <basickorean-vocab checkout> <new-output-directory> <data-version>');
    }
    const revision = execFileSync('git', ['-C', source, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
    destination = path.resolve(destination);
    if (existsSync(destination)) throw new Error('Korean dictionary output directory already exists.');
    const parent = path.dirname(destination);
    mkdirSync(parent, { recursive: true });
    const staging = mkdtempSync(path.join(parent, 'korean-build-'));
    try {
        const manifest = { schema: 1, version, source: SOURCE, revision, license: LICENSE, entries: 0, shards: {} };
        const buckets = new Map();
        const entriesById = new Set();
        const roman = new Map();
        for (const key of readJson(source, 'shards', 'manifest.json').keys) {
            const name = key + '.json';
            const core = readJson(source, 'shards', 'core', name);
            const translations = KOREAN_LANGUAGES.slice(1).map(language =>
                [language, readJson(source, 'shards', 'tr', language, name)]);
            for (const [word, rows] of Object.entries(core)) {
                const shard = koreanShard(koreanKey(word));
                const entries = adapt(word, rows, Object.fromEntries(translations.map(([lang, data]) => [lang, data[word]])));
                if (!buckets.has(shard)) buckets.set(shard, []);
                for (const entry of entries) {
                    if (entriesById.has(entry.id)) throw new Error('Duplicate source entry ID: ' + entry.id);
                    entriesById.add(entry.id);
                    buckets.get(shard).push(entry);
                    for (const spelling of new Set([romanize(entry.word), romanize(entry.korean.pronunciation ?? '')])) {
                        if (!spelling) continue;
                        if (!roman.has(spelling)) roman.set(spelling, new Map());
                        const words = roman.get(spelling);
                        const previous = words.get(entry.word);
                        if (!previous || compareWords(entry, previous) < 0) words.set(entry.word, entry);
                    }
                }
            }
        }
        const romanBuckets = new Map();
        for (const [spelling, words] of roman) {
            const shard = 'r-' + spelling[0];
            if (!romanBuckets.has(shard)) romanBuckets.set(shard, []);
            for (const entry of words.values()) romanBuckets.get(shard).push({ spelling, entry });
        }
        function writeShard(name, rows) {
            const compressed = gzipSync(JSON.stringify(rows), { level: 6 });
            writeFileSync(path.join(staging, name + '.json.gz'), compressed);
            manifest.shards[name] = { size: compressed.length, sha256: digest(compressed) };
        }
        for (const name of [...buckets.keys()].sort()) writeShard(name, buckets.get(name).sort(compareWords));
        for (const name of [...romanBuckets.keys()].sort()) {
            const rows = romanBuckets.get(name).sort((a, b) => compareWords(a.entry, b.entry));
            writeShard(name, rows.map(({ spelling, entry }) => [spelling, entry.word]));
        }
        manifest.entries = entriesById.size;
        const bytes = Buffer.from(JSON.stringify(manifest, null, 2) + '\n');
        writeFileSync(path.join(staging, 'manifest.json'), bytes);
        writeFileSync(path.join(staging, 'NOTICE.md'), [
            '# Korean dictionary data', '',
            'Korean Basic Dictionary (한국어기초사전), National Institute of Korean Language (국립국어원).',
            'Original: https://krdict.korean.go.kr/',
            'Adapted from ' + SOURCE + '/tree/' + revision, '',
            'License: ' + LICENSE + ' · https://creativecommons.org/licenses/by-sa/2.0/kr/legalcode', '',
            'This edition aligns four languages by source entry and sense, omits multimedia, repackages text into GZIP shards,',
            'and adds a derived Roman-letter lookup index.', ''
        ].join('\n'));
        writeFileSync(path.join(staging, 'LICENSE.txt'), readFileSync(path.join(source, 'LICENSE')));
        renameSync(staging, destination);
        console.log('Prepared %d entries in %d shards\nManifest SHA256: %s',
            manifest.entries, Object.keys(manifest.shards).length, digest(bytes));
    } finally {
        rmSync(staging, { recursive: true, force: true });
    }
}

if (require.main === module) {
    try {
        build(...process.argv.slice(2));
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}

module.exports = { adapt, romanize };
