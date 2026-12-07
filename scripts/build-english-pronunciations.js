'use strict';

const { mkdirSync, readFileSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { gunzipSync, gzipSync } = require('node:zlib');
const { digest, englishKey } = require('../lib/english-dictionary');

const [source, manifestPath, output] = process.argv.slice(2);
if (!source || !manifestPath || !output) {
    throw new Error('Usage: node scripts/build-english-pronunciations.js <ipa-dict/data> <English manifest> <output directory>');
}

function readPronunciations(locale) {
    const pronunciations = new Map();
    for (const line of readFileSync(path.join(source, locale + '.txt'), 'utf8').split(/\r?\n/u)) {
        const [word, transcription] = line.split('\t');
        if (!transcription) continue;
        const variants = transcription.split(/,\s+(?=\/)/u).filter(value => /^\/[^/\r\n]+\/$/u.test(value));
        if (!variants.length) continue;
        const key = englishKey(word);
        pronunciations.set(key, [...new Set([...(pronunciations.get(key) ?? []), ...variants])]);
    }
    return pronunciations;
}

const british = readPronunciations('en_UK');
const american = readPronunciations('en_US');
const { shards } = JSON.parse(readFileSync(manifestPath, 'utf8'));
mkdirSync(output, { recursive: true });
const totals = { words: 0, BrE: 0, AmE: 0, both: 0 };
for (const [letter, asset] of Object.entries(shards)) {
    const directory = path.dirname(manifestPath);
    let bytes;
    try {
        bytes = readFileSync(path.join(directory, letter + '.json.gz'));
    } catch (error) {
        if (error.code !== 'ENOENT') throw error;
        bytes = readFileSync(path.join(directory, asset.sha256 + '.json.gz'));
    }
    if (bytes.length !== asset.size || digest(bytes) !== asset.sha256) throw new Error('Invalid shard: ' + letter);
    const words = new Set(JSON.parse(gunzipSync(bytes)).map(row => englishKey(row.word)));
    const entries = {};
    for (const word of [...words].sort()) {
        const br = british.get(word);
        const am = american.get(word);
        totals.words++;
        if (br) totals.BrE++;
        if (am) totals.AmE++;
        if (br && am) totals.both++;
        if (br || am) entries[word] = { BrE: br, AmE: am };
    }
    writeFileSync(path.join(output, letter + '.json.gz'), gzipSync(JSON.stringify(entries)));
}
console.log(totals);
