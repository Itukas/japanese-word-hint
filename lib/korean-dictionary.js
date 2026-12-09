'use strict';

const { compareWords } = require('./dictionary');
const { VerifiedDictionary } = require('./verified-dictionary');

const KOREAN_LANGUAGES = ['ko', 'zh', 'ja', 'en'];
const HANGUL = /[가-힣]/u;
const LATIN_KEY = /^[a-z]+$/u;
const FORMAT = {
    label: 'Korean',
    cacheName: 'korean-dictionary',
    manifestLimit: 192 * 1024,
    shardPattern: /^(?:k-(?:[0-9a-f]{3}|other)|r-[a-z])$/u
};

function koreanKey(value) {
    return value.normalize('NFKC').trim().toLowerCase();
}

function koreanShard(key) {
    const syllable = /^-?([가-힣])/u.exec(key)?.[1];
    // Group syllables with the same initial and medial, allowing all 28 codas.
    return syllable ? 'k-' + Math.floor((syllable.charCodeAt(0) - 0xac00) / 28).toString(16).padStart(3, '0') : 'k-other';
}

function startsWithInitial(key, prefix, initial) {
    const next = key.charCodeAt(prefix.length);
    return next === initial || (next >= 0xac00 && next <= 0xd7a3 &&
        Math.floor((next - 0xac00) / 588) === initial - 0x1100);
}

class KoreanDictionary extends VerifiedDictionary {
    constructor(options) {
        super(options, FORMAT);
        // Share the five-shard LRU with Hangul, keeping only pointers in Roman indexes.
        options.signal.addEventListener('abort', () => {
            this.shards.clear();
            this.results.clear();
            this.shardBytes = 0;
            this.resultBytes = 0;
            this.assets = undefined;
            this.available = undefined;
            this.manifest = undefined;
        }, { once: true });
    }

    async read(shard) {
        const rows = await this.readRows(shard);
        if (shard.startsWith('r-')) {
            return rows.map(([match, word]) => ({ entry: { word }, keys: [[match, match]] }));
        }
        return rows.map(entry => ({ entry, keys: [[koreanKey(entry.word), entry.word]] }));
    }

    async search(value, exact = false, roman = false, limit = Infinity, options) {
        const key = koreanKey(value);
        const isRoman = roman && LATIN_KEY.test(key);
        if (!isRoman && !HANGUL.test(key)) return [];
        if (options?.cancelled?.isCancellationRequested) return [];
        const assets = await this.prepare();
        const shard = isRoman ? 'r-' + key[0] : koreanShard(key);
        if (!assets.has(shard)) return [];
        const partial = !exact && !isRoman && /[\u1100-\u1112]$/u.test(key);
        const prefix = partial ? key.slice(0, -1) : key;
        const accept = options?.accept;
        const initial = key.charCodeAt(key.length - 1);
        const romanWords = new Set();
        const matches = await this.searchShard(shard, prefix, exact, isRoman ? {
            limit,
            compact: true,
            cancelled: options?.cancelled,
            accept: entry => {
                if (romanWords.has(entry.word) || (accept && !accept(entry))) return false;
                romanWords.add(entry.word);
                return true;
            }
        } : options && partial ? {
            ...options,
            accept: (entry, match) => startsWithInitial(koreanKey(match), prefix, initial) &&
                (!accept || accept(entry, match))
        } : options);
        this.signal.throwIfAborted();
        if (isRoman) return this.resolveRoman(matches, options);
        if (partial && !options) {
            return matches.filter(({ match }) => startsWithInitial(koreanKey(match), prefix, initial));
        }
        return matches;
    }

    async resolveRoman(matches, options) {
        const groups = new Map();
        for (const { entry, match } of matches) {
            const key = koreanKey(entry.word);
            const shard = koreanShard(key);
            if (!groups.has(shard)) groups.set(shard, new Map());
            groups.get(shard).set(key, match);
        }
        const entries = [];
        for (const [shard, words] of groups) {
            this.signal.throwIfAborted();
            if (options?.cancelled?.isCancellationRequested) return [];
            const rows = await this.load(shard);
            for (const [key, match] of words) {
                const hits = await rows.search(key, true, options && {
                    compact: options.compact, cancelled: options.cancelled
                });
                for (const hit of hits) entries.push({ ...hit, match });
            }
        }
        this.signal.throwIfAborted();
        entries.sort((a, b) => compareWords(a.entry, b.entry));
        return entries;
    }
}

module.exports = { KoreanDictionary, KOREAN_LANGUAGES, koreanKey, koreanShard };
