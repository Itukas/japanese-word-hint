'use strict';

const { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } = require('node:fs');
const path = require('node:path');
const { gzipSync } = require('node:zlib');
const { compareWords } = require('../lib/dictionary');
const { LETTERS, VERSION, digest, englishKey } = require('../lib/english-dictionary');

function pronunciation(set) {
    // The source uses both square brackets and slashes for phonetic transcriptions.
    const match = /^\s*(?:\[([^\]\r\n]+)\]|\/([^/\r\n]+)\/)/u.exec(set);
    const value = (match?.[1] ?? match?.[2])?.trim();
    if (!value || value.length > 120 || !/[a-z\u0250-\u02af]/iu.test(value) ||
        /[^\p{Script=Latin}\p{Mark}\u0250-\u02ff\u03b8\u04d9\s.,;:'’·/()ˈˌːˑ-]/u.test(value)) return undefined;
    return '/' + value + '/';
}

function adapt(row, letter) {
    if (typeof row?.name !== 'string' || !Array.isArray(row.senses)) {
        throw new Error('Invalid English dictionary entry in ' + letter + '.json');
    }
    const word = row.name.trim();
    if (englishKey(word)[0] !== letter) throw new Error('English entry is in the wrong shard: ' + letter);
    const set = typeof row.set === 'string' ? row.set : '';
    const senses = row.senses.filter(sense => typeof sense?.desc === 'string' || typeof sense?.usage === 'string')
        .map(({ desc, usage }) => ({ desc: typeof desc === 'string' ? desc : '', usage: typeof usage === 'string' ? usage : '' }));
    return {
        id: 'en:' + word,
        word,
        rank: Number.isSafeInteger(row.rank) && row.rank > 0 ? row.rank : undefined,
        phonetic: pronunciation(set),
        english: { set, senses }
    };
}

function build(source, destination, version) {
    if (!source || !destination || !version || !VERSION.test(version)) {
        throw new Error('Usage: npm run build:english -- <hint_data> <new-output-directory> <data-version>');
    }
    destination = path.resolve(destination);
    if (existsSync(destination)) throw new Error('English dictionary output directory already exists.');
    const parent = path.dirname(destination);
    mkdirSync(parent, { recursive: true });
    const staging = mkdtempSync(path.join(parent, 'english-build-'));
    try {
        const manifest = { schema: 1, version, entries: 0, shards: {} };
        for (const letter of LETTERS) {
            const bytes = readFileSync(path.join(source, letter + '.json'), 'utf8');
            const rows = JSON.parse(bytes.replace(/^\uFEFF/u, '')).map(row => adapt(row, letter)).sort(compareWords);
            const compressed = gzipSync(JSON.stringify(rows), { level: 6 });
            writeFileSync(path.join(staging, letter + '.json.gz'), compressed);
            manifest.entries += rows.length;
            manifest.shards[letter] = { size: compressed.length, sha256: digest(compressed) };
        }
        const bytes = Buffer.from(JSON.stringify(manifest, null, 2) + '\n');
        writeFileSync(path.join(staging, 'manifest.json'), bytes);
        renameSync(staging, destination);
        console.log('Prepared %d entries in %d shards\nManifest SHA256: %s', manifest.entries, LETTERS.length, digest(bytes));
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

module.exports = { adapt, build, pronunciation };
