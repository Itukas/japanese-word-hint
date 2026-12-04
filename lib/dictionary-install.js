'use strict';

const { createHash } = require('node:crypto');
const { createWriteStream } = require('node:fs');
const { access, mkdir, mkdtemp, readFile, rename, rm, writeFile } = require('node:fs/promises');
const https = require('node:https');
const path = require('node:path');
const readline = require('node:readline');
const { Transform } = require('node:stream');
const { pipeline } = require('node:stream/promises');
const yauzl = require('yauzl');

const ASSET = {
    url: 'https://github.com/Itukas/japanese-word-hint/releases/download/v0.1.7/japanese-word-hint-0.1.7.vsix',
    fallbackUrl: 'https://api.github.com/repos/Itukas/japanese-word-hint/releases/assets/830886997',
    size: 84287252,
    sha256: '4704bfe9b7cfa521693be60d55a8c92b20ec3489db875efb2e1b4dc7037301da',
    entries: 217506,
    release: 'v2026-11-16',
};
const TRADITIONAL_ASSET = {
    url: 'https://github.com/Itukas/japanese-word-hint/releases/download/v0.1.7/tomoshi-vscode-dictionary-v2026-11-16.zip',
    fallbackUrl: 'https://api.github.com/repos/Itukas/japanese-word-hint/releases/assets/830653442',
    size: 31141089,
    sha256: '5fe8fbcd9f30681e22fbb9ba413b672284c9fc89259c0166b551ee7055fbf14a',
};
const ZIP_PREFIX = 'extension/dictionary/';
const SHARD_NAME = /^[jr]-[0-9a-f]{2}$/u;

function cacheDirectory(storage) {
    return path.join(storage, 'dictionary-' + ASSET.sha256.slice(0, 16));
}

async function readInstalled(directory) {
    const examples = JSON.parse(await readFile(path.join(directory, 'examples.json'), 'utf8'));
    const manifest = JSON.parse(await readFile(path.join(directory, 'runtime', 'manifest.json'), 'utf8'));
    if (manifest.release !== ASSET.release || manifest.entries !== ASSET.entries || !examples.entries
        || !Array.isArray(manifest.shards) || !manifest.shards.length
        || new Set(manifest.shards).size !== manifest.shards.length
        || !manifest.shards.every(shard => SHARD_NAME.test(shard))) {
        throw new Error('The dictionary data format or version does not match.');
    }
    return examples.entries;
}

function responseFor(url, signal, redirects = 5) {
    return new Promise((resolve, reject) => {
        const parsed = new URL(url);
        if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
            reject(new Error('Dictionary downloads require HTTPS.'));
            return;
        }

        const request = https.get(parsed, {
            signal,
            headers: { Accept: 'application/octet-stream', 'User-Agent': 'Japanese-Word-Hint', 'Cache-Control': 'no-cache' },
        }, response => {
            const { statusCode, headers } = response;
            if (statusCode >= 300 && statusCode < 400 && headers.location && redirects > 0) {
                response.resume();
                resolve(responseFor(new URL(headers.location, parsed), signal, redirects - 1));
            } else if (statusCode === 200) {
                resolve(response);
            } else {
                response.resume();
                reject(new Error(parsed.hostname + ' returned HTTP ' + statusCode + '.'));
            }
        });
        request.setTimeout(30000, () => request.destroy(new Error('The connection to GitHub timed out.')));
        request.once('error', reject);
    });
}

async function download(asset, archive, signal, report) {
    const hash = createHash('sha256');
    let received = 0;
    let reported = 0;
    const response = await responseFor(asset.url, signal).catch(error => {
        if (signal.aborted) throw error;
        return responseFor(asset.fallbackUrl, signal);
    });
    const inspect = new Transform({
        transform(chunk, encoding, callback) {
            received += chunk.length;
            if (received > asset.size) {
                callback(new Error('The download exceeds the expected size.'));
                return;
            }
            hash.update(chunk);
            const percent = Math.floor(received * 100 / asset.size);
            if (percent >= reported + 5 || percent === 100) {
                report({ increment: percent - reported, message: percent + '%' });
                reported = percent;
            }
            callback(null, chunk);
        }
    });
    await pipeline(response, inspect, createWriteStream(archive, { flags: 'wx' }), { signal });
    if (received !== asset.size || hash.digest('hex') !== asset.sha256) {
        throw new Error('The dictionary download failed integrity verification.');
    }
}

async function extract(archive, directory, signal) {
    await mkdir(path.join(directory, 'runtime'), { recursive: true });
    const zip = await yauzl.openPromise(archive, { strictFileNames: true });
    const extracted = new Set();
    try {
        for await (const entry of zip.eachEntry()) {
            const name = entry.fileName;
            if (!name.startsWith(ZIP_PREFIX)) continue;
            const relative = name.slice(ZIP_PREFIX.length);
            if (relative !== 'examples.json' && relative !== 'runtime/manifest.json'
                && !/^runtime\/[jr]-[0-9a-f]{2}\.json\.gz$/u.test(relative)) continue;
            const target = path.join(directory, relative);
            const stream = await zip.openReadStreamPromise(entry);
            await pipeline(stream, createWriteStream(target, { flags: 'wx' }), { signal });
            extracted.add(relative);
        }
    } finally {
        zip.close();
    }

    const examples = await readInstalled(directory);
    const manifest = JSON.parse(await readFile(path.join(directory, 'runtime', 'manifest.json'), 'utf8'));
    if (extracted.size !== manifest.shards.length + 2 ||
        !manifest.shards.every(shard => extracted.has('runtime/' + shard + '.json.gz'))) {
        throw new Error('The dictionary shards are incomplete.');
    }
    return examples;
}

async function installDictionary(storage, signal, report, onUnpack) {
    const destination = cacheDirectory(storage);
    await mkdir(storage, { recursive: true });
    const work = await mkdtemp(path.join(storage, 'dictionary-download-'));
    try {
        const archive = path.join(work, 'dictionary.vsix');
        const staging = path.join(work, 'contents');
        await download(ASSET, archive, signal, report);
        onUnpack();
        const examples = await extract(archive, staging, signal);
        signal.throwIfAborted?.();
        try {
            await rename(staging, destination);
            return { directory: destination, examples };
        } catch (error) {
            // Another VS Code window may have installed this same version first.
            if (!(await access(destination).then(() => true, () => false))) throw error;
            return { directory: destination, examples: await readInstalled(destination) };
        }
    } finally {
        await rm(work, { recursive: true, force: true });
    }
}

function traditionalFile(storage) {
    return path.join(storage, 'zh-tw-' + TRADITIONAL_ASSET.sha256.slice(0, 16) + '.json');
}

async function readTraditional(storage) {
    return JSON.parse(await readFile(traditionalFile(storage), 'utf8'));
}

async function extractTraditional(archive, signal) {
    const zip = await yauzl.openPromise(archive, { strictFileNames: true });
    const glosses = Object.create(null);
    try {
        for await (const entry of zip.eachEntry()) {
            if (entry.fileName !== 'tomoshi-vscode-dictionary.json') continue;
            const stream = await zip.openReadStreamPromise(entry);
            const lines = readline.createInterface({ input: stream, crlfDelay: Infinity });
            try {
                for await (const rawLine of lines) {
                    if (signal.aborted) {
                        const error = new Error('Dictionary extraction cancelled.');
                        error.name = 'AbortError';
                        throw error;
                    }
                    const line = rawLine.trim();
                    // This checksum-pinned export writes one complete entry per line.
                    if (!line.startsWith('{"id":')) continue;
                    const { id, meaning_zh_tw } = JSON.parse(line.endsWith(',') ? line.slice(0, -1) : line);
                    if (!/^\d+$/u.test(id) || Object.hasOwn(glosses, id) ||
                        !Array.isArray(meaning_zh_tw) || !meaning_zh_tw.length ||
                        !meaning_zh_tw.every(value => typeof value === 'string')) {
                        throw new Error('Invalid Traditional Chinese dictionary entry.');
                    }
                    glosses[id] = meaning_zh_tw;
                }
            } finally {
                lines.close();
                stream.destroy();
            }
            break;
        }
    } finally {
        zip.close();
    }
    if (Object.keys(glosses).length !== ASSET.entries) {
        throw new Error('The Traditional Chinese dictionary is incomplete.');
    }
    return glosses;
}

async function installTraditional(storage, signal, report, onUnpack) {
    await mkdir(storage, { recursive: true });
    const work = await mkdtemp(path.join(storage, 'zh-tw-download-'));
    try {
        const archive = path.join(work, 'dictionary.zip');
        const staging = path.join(work, 'glosses.json');
        await download(TRADITIONAL_ASSET, archive, signal, report);
        onUnpack();
        const glosses = await extractTraditional(archive, signal);
        await writeFile(staging, JSON.stringify(glosses), { flag: 'wx', signal });
        try {
            await rename(staging, traditionalFile(storage));
            return glosses;
        } catch (error) {
            if (!(await access(traditionalFile(storage)).then(() => true, () => false))) throw error;
            return readTraditional(storage);
        }
    } finally {
        await rm(work, { recursive: true, force: true });
    }
}

module.exports = { cacheDirectory, readInstalled, installDictionary, readTraditional, installTraditional };
