'use strict';

const { createHash } = require('node:crypto');
const { mkdir, mkdtemp, readFile, rename, rm, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { promisify } = require('node:util');
const { gunzip } = require('node:zlib');
const { Dictionary } = require('./dictionary');
const { download, responseFor } = require('./dictionary-install');

const unzip = promisify(gunzip);
const FORM_CACHE_LIMIT = 2;
const LETTERS = 'abcdefghijklmnopqrstuvwxyz';
const VERSION = /^[a-z0-9][a-z0-9._-]{0,79}$/iu;
const SHA256 = /^[0-9a-f]{64}$/u;
const MANIFEST_LIMIT = 32 * 1024;
const SHARD_LIMIT = 32 * 1024 * 1024;

function digest(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

function englishKey(value) {
    return value.normalize('NFKC').replace(/’/gu, "'").toLowerCase();
}

function validateManifest(bytes) {
    if (bytes.length > MANIFEST_LIMIT) throw new Error('English dictionary manifest is too large.');
    const document = JSON.parse(bytes);
    const { schema, version, shards } = document ?? {};
    if (schema !== 1 || typeof version !== 'string' || !VERSION.test(version) ||
        !shards || typeof shards !== 'object' || Array.isArray(shards)) {
        throw new Error('Invalid English dictionary manifest or version.');
    }
    const assets = Object.entries(shards);
    if (!assets.length || !assets.every(([letter, asset]) => /^[a-z]$/u.test(letter) &&
        Number.isSafeInteger(asset?.size) && asset.size > 0 && asset.size <= SHARD_LIMIT &&
        typeof asset.sha256 === 'string' && SHA256.test(asset.sha256))) {
        throw new Error('Invalid English dictionary shard metadata.');
    }
    return new Map(assets);
}

async function verifiedFile(file, hash, size, signal) {
    const bytes = await readFile(file, { signal }).catch(error => {
        if (error.code !== 'ENOENT') throw error;
    });
    if (bytes && (size === undefined || bytes.length === size) && digest(bytes) === hash) return bytes;
    return undefined;
}

async function readRemoteManifest(url, signal) {
    const response = await responseFor(url, signal);
    const parts = [];
    let length = 0;
    for await (const part of response) {
        length += part.length;
        if (length > MANIFEST_LIMIT) throw new Error('English dictionary manifest is too large.');
        parts.push(part);
    }
    return Buffer.concat(parts, length);
}

class EnglishDictionary extends Dictionary {
    constructor({ source, manifestHash, storage, signal, withProgress, formsDirectory = path.join(__dirname, '..', 'dictionary', 'english-forms') }) {
        super(source);
        this.signal = signal;
        this.withProgress = withProgress;
        this.formsDirectory = formsDirectory;
        this.forms = new Map();
        this.manifestHash = manifestHash.toLowerCase();
        this.cache = path.join(storage, 'english-dictionary');
        if (!path.isAbsolute(source)) {
            const url = new URL(source);
            if (url.protocol !== 'https:' || url.username || url.password || !SHA256.test(this.manifestHash)) {
                throw new Error('Remote English dictionaries require an HTTPS manifest and its SHA256.');
            }
            this.remote = url;
        }
    }

    prepare() {
        this.manifest ??= this.prepareAssets().then(assets => {
            this.assets = assets;
            return assets;
        }).catch(error => {
            this.manifest = undefined;
            throw error;
        });
        return this.manifest;
    }

    async missingAssets(assets) {
        const missing = [];
        for (const [letter, { size, sha256 }] of assets) {
            const file = path.join(this.cache, sha256 + '.json.gz');
            if (!await verifiedFile(file, sha256, size, this.signal)) {
                missing.push({ file, url: new URL(letter + '.json.gz', this.remote), size, sha256 });
            }
        }
        return missing;
    }

    async prepareAssets() {
        if (!this.remote) {
            return validateManifest(await readFile(path.join(this.directory, 'manifest.json'), { signal: this.signal }));
        }
        const file = path.join(this.cache, this.manifestHash + '.json');
        const cached = await verifiedFile(file, this.manifestHash, undefined, this.signal);
        let assets = cached && validateManifest(cached);
        let missing = assets && await this.missingAssets(assets);
        if (missing && !missing.length) return assets;
        return this.withProgress(async (signal, report) => {
            if (!assets) {
                const bytes = await readRemoteManifest(this.remote, signal);
                if (digest(bytes) !== this.manifestHash) throw new Error('English dictionary manifest failed SHA256 verification.');
                assets = validateManifest(bytes);
                await this.cacheAsset(file, signal, temporary => writeFile(temporary, bytes, { signal }));
                missing = await this.missingAssets(assets);
            }
            let completed = assets.size - missing.length;
            for (let offset = 0; offset < missing.length; offset += 4) {
                signal.throwIfAborted();
                const results = await Promise.allSettled(missing.slice(offset, offset + 4).map(async asset => {
                    await this.cacheAsset(asset.file, signal, temporary => download(asset, temporary, signal, () => {}));
                    const current = ++completed;
                    report({ increment: 100 / missing.length, message: current + '/' + assets.size });
                }));
                const failure = results.find(result => result.status === 'rejected');
                if (failure) throw failure.reason;
            }
            return assets;
        });
    }

    async cacheAsset(destination, signal, write) {
        await mkdir(this.cache, { recursive: true });
        const staging = await mkdtemp(path.join(this.cache, 'download-'));
        try {
            const temporary = path.join(staging, 'asset');
            await write(temporary);
            signal.throwIfAborted();
            await rename(temporary, destination);
        } finally {
            await rm(staging, { recursive: true, force: true });
        }
    }

    async read(letter) {
        const { size, sha256 } = this.assets.get(letter);
        const name = letter + '.json.gz';
        const file = this.remote ? path.join(this.cache, sha256 + '.json.gz') : path.join(this.directory, name);
        const bytes = await verifiedFile(file, sha256, size, this.signal);
        if (!bytes && this.remote) this.manifest = undefined;
        if (!bytes) throw new Error('English dictionary shard failed size or SHA256 verification: ' + name);
        const rows = JSON.parse(await unzip(bytes, { maxOutputLength: SHARD_LIMIT }));
        this.signal.throwIfAborted();
        return rows.map(entry => ({ entry, keys: [[englishKey(entry.word), entry.word]] }));
    }

    async search(value, exact = false) {
        const key = englishKey(value);
        const letter = key[0];
        if (!letter || !LETTERS.includes(letter)) return [];
        this.signal.throwIfAborted();
        await this.prepare();
        this.signal.throwIfAborted();
        if (!this.assets.has(letter)) return [];
        const matches = await this.searchShard(letter, key, exact);
        this.signal.throwIfAborted();
        // Keep case variants as separate headwords and prefer the exact spelling for lookup.
        if (!exact || matches.length < 2) return matches;
        return [...matches].sort((left, right) => Number(right.match === value) - Number(left.match === value));
    }

    async searchHover(value) {
        const exact = await this.search(value, true);
        if (exact.length) return exact;

        const key = englishKey(value);
        const letter = key[0];
        if (!letter || !LETTERS.includes(letter)) return [];
        const forms = await this.loadForms(letter);
        this.signal.throwIfAborted();
        const headword = Object.hasOwn(forms, key) ? forms[key] : undefined;
        if (typeof headword !== 'string' || englishKey(headword) === key) return [];
        const matches = await this.search(headword, true);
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
