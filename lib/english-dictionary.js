'use strict';

const { readFile } = require('node:fs/promises');
const path = require('node:path');
const { promisify } = require('node:util');
const { gunzip } = require('node:zlib');
const { VerifiedDictionary, VERSION, digest } = require('./verified-dictionary');

const unzip = promisify(gunzip);
const FORM_CACHE_LIMIT = 2;
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const FORMAT = {
    label: 'English',
    cacheName: 'english-dictionary',
    manifestLimit: 32 * 1024,
    shardPattern: /^[a-z]$/u
};

function englishKey(value) {
    return value.normalize('NFKC').replace(/’/gu, "'").toLowerCase();
}

class EnglishDictionary extends VerifiedDictionary {
    constructor({ pronunciationsDirectory = path.join(__dirname, '..', 'dictionary', 'english-pronunciations'),
        formsDirectory = path.join(__dirname, '..', 'dictionary', 'english-forms'), ...options }) {
        super(options, FORMAT);
        this.formsDirectory = formsDirectory;
        this.pronunciationsDirectory = pronunciationsDirectory;
        this.forms = new Map();
    }

    async read(letter) {
        const [rows, pronunciations] = await Promise.all([
            this.readRows(letter),
            readFile(path.join(this.pronunciationsDirectory, letter + '.json.gz'), { signal: this.signal })
                .then(bytes => unzip(bytes))
                .then(bytes => JSON.parse(bytes))
                .catch(error => {
                    if (error.code !== 'ENOENT') throw error;
                    return {};
                })
        ]);
        this.signal.throwIfAborted();
        return rows.map(entry => {
            const key = englishKey(entry.word);
            if (Object.hasOwn(pronunciations, key)) entry.pronunciations = pronunciations[key];
            return { entry, keys: [[key, entry.word]] };
        });
    }

    async search(value, exact = false, options) {
        const key = englishKey(value);
        const letter = key[0];
        if (!letter || !LETTERS.includes(letter) || options?.cancelled?.isCancellationRequested) return [];
        this.signal.throwIfAborted();
        await this.prepare();
        this.signal.throwIfAborted();
        if (!this.assets.has(letter)) return [];
        const matches = await this.searchShard(letter, key, exact, options);
        this.signal.throwIfAborted();
        // Keep case variants as separate headwords and prefer the exact spelling for lookup.
        if (!exact || matches.length < 2) return matches;
        return [...matches].sort((left, right) => Number(right.match === value) - Number(left.match === value));
    }

    async searchHover(value, cancelled) {
        const exact = await this.search(value, true, { cancelled });
        if (cancelled?.isCancellationRequested) return [];
        if (exact.length) return exact;

        const key = englishKey(value);
        const letter = key[0];
        if (!letter || !LETTERS.includes(letter)) return [];
        const forms = await this.loadForms(letter);
        this.signal.throwIfAborted();
        if (cancelled?.isCancellationRequested) return [];
        const headword = Object.hasOwn(forms, key) ? forms[key] : undefined;
        if (typeof headword !== 'string' || englishKey(headword) === key) return [];
        const matches = await this.search(headword, true, { cancelled });
        return matches.map(match => ({ ...match, entry: { ...match.entry, inflectedFrom: value } }));
    }

    loadForms(letter) {
        let shard = this.forms.get(letter);
        if (shard) {
            this.forms.delete(letter);
        } else {
            shard = readFile(path.join(this.formsDirectory, letter + '.json.gz'), { signal: this.signal })
                .then(bytes => unzip(bytes))
                .then(bytes => JSON.parse(bytes))
                .catch(error => {
                    if (this.forms.get(letter) === shard) this.forms.delete(letter);
                    throw error;
                });
        }
        this.forms.set(letter, shard);
        if (this.forms.size > FORM_CACHE_LIMIT) this.forms.delete(this.forms.keys().next().value);
        return shard;
    }
}

module.exports = { EnglishDictionary, LETTERS, VERSION, digest, englishKey };
