'use strict';

const { mkdtemp, readFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { promisify } = require('node:util');
const { gunzip } = require('node:zlib');
const { toHiragana, toRomaji } = require('wanakana');

const unzip = promisify(gunzip);
const { BinaryShard } = require('./binary-shard');
const SHARD_LIMIT = 5;
const SHARD_BYTES = 20 * 1024 * 1024;
const RESULT_BYTES = 512 * 1024;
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
    constructor(directory, { diskBacked = false, indexBytes = SHARD_BYTES } = {}) {
        this.directory = directory;
        this.diskBacked = diskBacked;
        this.indexBytes = indexBytes;
        this.nextDetailFile = 0;
        this.diskIndexes = new Map();
        this.shards = new Map();
        this.pending = new Map();
        this.results = new Map();
        this.shardBytes = 0;
        this.resultBytes = 0;
    }

    dispose() {
        this.disposed = true;
        this.disposal ??= this.clear();
        return this.disposal;
    }

    async clear() {
        await Promise.allSettled(this.pending.values());
        this.shards.clear();
        this.results.clear();
        if (this.detailDirectory) {
            const directory = await this.detailDirectory.catch(() => undefined);
            if (directory) await rm(directory, { recursive: true, force: true, maxRetries: 3 }).catch(() => {});
            this.diskIndexes.clear();
        }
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
            const promise = this.loadIndex(shard).then(data => {
                this.signal?.throwIfAborted();
                if (this.disposed || data.bytes > this.indexBytes) return data;
                this.shards.set(shard, data);
                this.shardBytes += data.bytes;
                while ((!this.diskBacked && this.shards.size > SHARD_LIMIT) || this.shardBytes > this.indexBytes) {
                    const oldest = this.shards.keys().next().value;
                    this.shardBytes -= this.shards.get(oldest).bytes;
                    this.shards.delete(oldest);
                    if (!this.diskBacked) {
                        this.results.clear();
                        this.resultBytes = 0;
                    }
                }
                return data;
            }).finally(() => this.pending.delete(shard));
            this.pending.set(shard, promise);
        }
        return this.pending.get(shard);
    }

    async loadIndex(shard) {
        const saved = this.diskIndexes.get(shard);
        if (saved) {
            try {
                return await BinaryShard.readIndex(saved);
            } catch {
                this.diskIndexes.delete(shard);
            }
        }

        const rows = await this.read(shard);
        this.signal?.throwIfAborted();
        const index = new BinaryShard(rows);
        if (this.diskBacked && !this.disposed) {
            try {
                this.detailDirectory ??= mkdtemp(path.join(tmpdir(), 'japanese-word-hint-'))
                    .catch(error => { this.detailDirectory = undefined; throw error; });
                const directory = await this.detailDirectory;
                const sequence = this.nextDetailFile++;
                await index.storeDetails(path.join(directory, sequence + '.details'));
                const saved = await index.saveIndex(path.join(directory, sequence + '.index'));
                this.diskIndexes.set(shard, saved);
            } catch {
                // Temporary storage can be read-only or full. The verified
                // source and in-memory index can still serve this query.
            }
        }
        return index;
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

    async search(value, exact = false, options) {
        const key = lookupKey(value);
        const alternate = alternateRomajiKey(key, exact);
        if (alternate === key) return this.searchKey(key, exact, options);

        if (options) {
            const primary = await this.searchKey(key, exact, options);
            const limit = options.limit ?? Infinity;
            if (primary.length >= limit || options.cancelled?.isCancellationRequested) return primary;
            const seen = new Set(primary.map(({ entry }) => entry.id));
            const variants = await this.searchKey(alternate, exact, {
                ...options, limit: limit - primary.length,
                accept: seen.size ? (entry, match) => !seen.has(entry.id) && (!options.accept || options.accept(entry, match))
                    : options.accept
            });
            return [...primary, ...variants];
        }

        const [primary, variants] = await Promise.all([
            this.searchKey(key, exact),
            this.searchKey(alternate, exact),
        ]);
        const seen = new Set(primary.map(({ entry }) => entry.id));
        return [...primary, ...variants.filter(({ entry }) => !seen.has(entry.id))];
    }

    async searchKey(prefix, exact, options) {
        if (options?.cancelled?.isCancellationRequested) return [];
        const shard = shardFor(prefix);
        if (!shard || !suitableForm(prefix)) return [];
        return this.searchShard(shard, prefix, exact, options);
    }

    async searchShard(shard, prefix, exact, options) {
        this.signal?.throwIfAborted();
        if (options?.cancelled?.isCancellationRequested) return [];
        const compact = options?.compact === true;
        const cacheKey = shard + ':' + JSON.stringify([exact, prefix, compact, options?.limit ?? null]);
        const cacheable = !options?.accept;
        if (cacheable && this.results.has(cacheKey)) {
            const cached = this.results.get(cacheKey);
            this.results.delete(cacheKey);
            this.results.set(cacheKey, cached);
            return cached.matches;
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
        if (!this.available.has(shard) || options?.cancelled?.isCancellationRequested) return [];
        const rows = await this.load(shard);
        this.signal?.throwIfAborted();
        if (options?.cancelled?.isCancellationRequested) return [];
        const matches = await rows.search(prefix, exact, options);
        if (options?.cancelled?.isCancellationRequested) return [];
        if (cacheable && matches.length <= 100 && (!compact || rows.file)) {
            const bytes = Buffer.byteLength(JSON.stringify(matches)) * 3 + cacheKey.length * 2 + 128
                + (compact ? matches.length * 300 : 0);
            if (bytes <= RESULT_BYTES) {
                while (this.resultBytes + bytes > RESULT_BYTES) {
                    const oldest = this.results.keys().next().value;
                    this.resultBytes -= this.results.get(oldest).bytes;
                    this.results.delete(oldest);
                }
                this.results.set(cacheKey, { matches, bytes });
                this.resultBytes += bytes;
            }
        }
        return matches;
    }
}

module.exports = { Dictionary, compareWords, completionForms, lookupKey, normalize, shardFor, suitableForm, JAPANESE, ROMAJI };
