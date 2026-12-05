'use strict';

const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { promisify } = require('node:util');
const { gunzip } = require('node:zlib');
const { toHiragana, toRomaji } = require('wanakana');

const unzip = promisify(gunzip);
const SHARD_LIMIT = 5;
const RESULT_LIMIT = 100;
const JAPANESE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々〆]/u;
const ROMAJI = /^[a-zāīūēō'’-]+$/u;

function normalize(value) {
    return value.normalize('NFKC').toLowerCase()
        .replace(/’/g, "'")
        .replace(/[ァ-ヶヽヾ]/gu, char => String.fromCodePoint(char.codePointAt(0) - 0x60));
}

function lookupKey(value) {
    const text = normalize(value);
    return ROMAJI.test(text) ? text.normalize('NFD').replace(/\u0304/gu, '') : text;
}

function alternateRomajiKey(key, exact) {
    if (!ROMAJI.test(key)) return key;

    // Keep unfinished alternate digraphs searchable before the final vowel is typed.
    const tails = { shy: 'sh', sy: 'sh', ty: 'ch', zy: 'j' };
    const input = exact ? key : key.replace(/(?:shy|sy|ty|zy)$/u, tail => tails[tail]);
    const kana = toHiragana(input, { IMEMode: !exact });
    const match = /^[\p{Script=Hiragana}ー]+([a-z]*)$/u.exec(kana);
    if (!match) return input;

    const canonical = toRomaji(kana);
    if (match[1]) return exact ? key : canonical;
    return canonical === key ? key : kana;
}

function shardFor(key) {
    if (!key) return undefined;
    if (ROMAJI.test(key)) return 'r-' + key[0].codePointAt(0).toString(16);
    return 'j-' + (key.codePointAt(0) % 128).toString(16).padStart(2, '0');
}

function completionForms(entry) {
    return [...new Set([entry.word, ...entry.spellings, ...entry.readings, ...entry.romanizations])];
}

function suitableForm(value) {
    return value === '〜' || JAPANESE.test(value) || ROMAJI.test(value);
}

function compareWords(left, right) {
    return (left.rank ?? Number.MAX_SAFE_INTEGER) - (right.rank ?? Number.MAX_SAFE_INTEGER)
        || [...left.word].length - [...right.word].length
        || (left.word < right.word ? -1 : left.word > right.word ? 1 : 0)
        || left.id.localeCompare(right.id, 'en');
}

class Dictionary {
    constructor(directory) {
        this.directory = directory;
        this.shards = new Map();
        this.pending = new Map();
        this.results = new Map();
    }

    async load(shard) {
        this.signal?.throwIfAborted();
        if (this.shards.has(shard)) {
            const data = this.shards.get(shard);
            this.shards.delete(shard);
            this.shards.set(shard, data);
            return data;
        }
        if (!this.pending.has(shard)) {
            const promise = this.read(shard).then(data => {
                this.signal?.throwIfAborted();
                this.shards.set(shard, data);
                if (this.shards.size > SHARD_LIMIT) {
                    this.shards.delete(this.shards.keys().next().value);
                    this.results.clear();
                }
                return data;
            }).finally(() => this.pending.delete(shard));
            this.pending.set(shard, promise);
        }
        return this.pending.get(shard);
    }

    async read(shard) {
        try {
            const compressed = await readFile(path.join(this.directory, shard + '.json.gz'));
            const rows = JSON.parse(await unzip(compressed));
            return rows.map(entry => ({
                entry,
                keys: completionForms(entry).filter(form => suitableForm(normalize(form)))
                    .map(form => [lookupKey(form), form]).filter(([key]) => shardFor(key) === shard)
            }));
        } catch (error) {
            if (error.code === 'ENOENT' && this.available && !this.available.has(shard)) return [];
            throw error;
        }
    }

    async search(value, exact = false) {
        const key = lookupKey(value);
        const alternate = alternateRomajiKey(key, exact);
        if (alternate === key) return this.searchKey(key, exact);

        const [primary, variants] = await Promise.all([
            this.searchKey(key, exact),
            this.searchKey(alternate, exact),
        ]);
        const seen = new Set(primary.map(({ entry }) => entry.id));
        return [...primary, ...variants.filter(({ entry }) => !seen.has(entry.id))];
    }

    async searchKey(prefix, exact) {
        const shard = shardFor(prefix);
        if (!shard || !suitableForm(prefix)) return [];
        return this.searchShard(shard, prefix, exact);
    }

    async searchShard(shard, prefix, exact) {
        this.signal?.throwIfAborted();
        const cacheKey = JSON.stringify([exact, prefix]);
        if (this.results.has(cacheKey)) {
            const cached = this.results.get(cacheKey);
            this.results.delete(cacheKey);
            this.results.set(cacheKey, cached);
            return cached;
        }
        if (!this.manifest) {
            this.manifest = readFile(path.join(this.directory, 'manifest.json'), 'utf8')
                .then(text => new Set(JSON.parse(text).shards))
                .catch(error => {
                    this.manifest = undefined;
                    throw error;
                });
        }
        this.available = await this.manifest;
        if (!this.available.has(shard)) return [];
        const rows = await this.load(shard);
        this.signal?.throwIfAborted();
        const matches = [];
        for (const { entry, keys } of rows) {
            const match = keys.find(([key]) => exact ? key === prefix : key.startsWith(prefix));
            if (match) matches.push({ entry, match: match[1] });
        }
        if (this.results.size >= RESULT_LIMIT) this.results.delete(this.results.keys().next().value);
        this.results.set(cacheKey, matches);
        return matches;
    }
}

module.exports = { Dictionary, compareWords, completionForms, lookupKey, normalize, shardFor, suitableForm, JAPANESE, ROMAJI };
