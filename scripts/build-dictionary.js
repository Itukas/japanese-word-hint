'use strict';

const { readFileSync, writeFileSync, mkdirSync } = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const { toRomaji } = require('wanakana');
const { compareWords, completionForms, lookupKey, normalize, shardFor, suitableForm } = require('../lib/dictionary');

const inputPath = process.argv[2];
const dictionaryPath = process.argv[3];
if (!inputPath) {
    console.error('Usage: npm run build -- <dictionary.json> [prepared-dictionary.json]');
    process.exit(1);
}

const root = path.join(__dirname, '..');
const output = path.join(root, 'dictionary', 'runtime');
const dictionary = JSON.parse(readFileSync(inputPath, 'utf8').replace(/^\uFEFF/u, ''));
const entries = dictionary.entries;
const buckets = new Map();
const sources = dictionary.provenance.fields;
if (sources.meaning_ja) {
    sources.meaning_jp = sources.meaning_ja;
    delete sources.meaning_ja;
}
sources['romaji, romanizations'] = { tool: 'WanaKana', url: 'https://wanakana.com/', input: 'JMdict kana readings' };
const originalModifications = dictionary.provenance.modifications.replace(/ Romanizations generated from kana with WanaKana\.$/u, '');
dictionary.provenance.modifications = originalModifications + ' Romanizations generated from kana with WanaKana.';

function romanize(reading) {
    if (!/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(reading)) return '';
    const value = toRomaji(reading.normalize('NFKC')).toLowerCase();
    return /^[a-z'’-]+$/u.test(value) && /[a-z]/u.test(value) ? value : '';
}

for (const entry of entries) {
    entry.meaning_jp = entry.meaning_jp ?? entry.meaning_ja;
    delete entry.meaning_ja;
    entry.romaji = romanize(entry.reading);
    entry.romanizations = [...new Set([entry.romaji, ...entry.readings.map(romanize)].filter(Boolean))];
    const shards = new Set(completionForms(entry).filter(form => suitableForm(normalize(form)))
        .map(form => shardFor(lookupKey(form))).filter(Boolean));
    // Traditional Chinese is available in the reusable data export. The VSIX displays jp/zh/en.
    const { meaning_zh_tw, ...runtimeEntry } = entry;
    for (const shard of shards) {
        if (!buckets.has(shard)) buckets.set(shard, []);
        buckets.get(shard).push(runtimeEntry);
    }
}

if (dictionaryPath) {
    const { entries: allEntries, ...header } = dictionary;
    const fd = require('node:fs').openSync(dictionaryPath, 'w');
    try {
        const write = content => require('node:fs').writeSync(fd, content);
        write(JSON.stringify(header, null, 2).slice(0, -2) + ',\n  "entries": [\n');
        for (let i = 0; i < allEntries.length; i++) {
            if (i > 0) write(',\n');
            write('    ' + JSON.stringify(allEntries[i]));
        }
        write('\n  ]\n}\n');
    } finally {
        require('node:fs').closeSync(fd);
    }
}

mkdirSync(output, { recursive: true });
for (const [shard, rows] of buckets) {
    rows.sort(compareWords);
    writeFileSync(path.join(output, shard + '.json.gz'), gzipSync(JSON.stringify(rows), { level: 6 }));
}
writeFileSync(path.join(output, 'manifest.json'), JSON.stringify({
    entries: entries.length,
    release: dictionary.provenance.release,
    shards: [...buckets.keys()].sort()
}) + '\n');
console.log('Prepared %d entries in %d shards', entries.length, buckets.size);
