'use strict';

const assert = require('node:assert/strict');
const { mkdtemp, readdir, rm, writeFile } = require('node:fs/promises');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { Readable } = require('node:stream');
const { test } = require('node:test');
const { gzipSync } = require('node:zlib');
const { EnglishDictionary, digest } = require('../lib/english-dictionary');
const { englishTarget } = require('../lib/input');
const { adapt, pronunciation } = require('../scripts/build-english-dictionary');

const rows = [
    adapt({ name: 'resume', set: '[rɪˈzjuːm], verb', senses: [{ desc: 'Start again.', usage: 'Resume work.' }], rank: 12 }, 'r'),
    adapt({ name: 'Resume', set: 'heading', senses: [{ desc: 'Original description.' }], rank: 30 }, 'r')
];
const shard = gzipSync(JSON.stringify(rows));
const manifest = Buffer.from(JSON.stringify({
    schema: 1, version: 'test-1', shards: { r: { size: shard.length, sha256: digest(shard) } }
}));

async function directory(t) {
    const root = await mkdtemp(path.join(os.tmpdir(), 'jwh-english-'));
    t.after(() => rm(root, { recursive: true, force: true }));
    return root;
}

function dictionary(storage, options = {}) {
    const { signal } = new AbortController();
    return new EnglishDictionary({
        source: storage, storage, signal, manifestHash: digest(manifest),
        withProgress: operation => operation(signal, () => {}), ...options
    });
}

function fakeHttps(t, assets) {
    const requests = [];
    t.mock.method(https, 'get', (url, { signal }, receive) => {
        requests.push(url.pathname);
        const asset = assets[url.pathname];
        assert.ok(asset, 'Unexpected download: ' + url.pathname);
        const response = Readable.from(typeof asset === 'function' ? asset(signal) : [asset], { signal });
        response.statusCode = 200;
        response.headers = {};
        queueMicrotask(() => receive(response));
        return { setTimeout() {}, once() {} };
    });
    return requests;
}

test('English import preserves senses and usage, and extracts only available phonetics', () => {
    assert.equal(rows[0].phonetic, '/rɪˈzjuːm/');
    assert.deepEqual(rows[0].english.senses, [{ desc: 'Start again.', usage: 'Resume work.' }]);
    assert.equal(rows[1].english.set, 'heading');
    assert.equal(rows[1].phonetic, undefined);
    assert.equal(pronunciation('/dəˈkleə/ noun'), '/dəˈkleə/');
    assert.equal(pronunciation('[说明] noun'), undefined);
    assert.equal(pronunciation('adj. short gloss'), undefined);
    assert.throws(() => adapt({ name: 'resume', senses: [] }, 'a'), /wrong shard/u);
});

test('English hover prefers exact entries and uses at most two cached form shards', async t => {
    const root = await directory(t);
    await writeFile(path.join(root, 'manifest.json'), manifest);
    await writeFile(path.join(root, 'r.json.gz'), shard);
    const local = dictionary(root, { formsDirectory: root });
    const exact = await local.searchHover('Resume');
    assert.equal(exact[0].entry.word, 'Resume');
    assert.equal(exact[0].entry.inflectedFrom, undefined);
    assert.equal(local.forms.size, 0);

    // Use a separate directory for form fixtures so entry data remains untouched.
    const forms = await directory(t);
    local.formsDirectory = forms;
    for (const [letter, entries] of Object.entries({ r: { resumes: 'resume' }, a: {}, b: {} })) {
        await writeFile(path.join(forms, letter + '.json.gz'), gzipSync(JSON.stringify(entries)));
    }
    assert.deepEqual(await local.search('resumes'), []);
    const hit = await local.searchHover('RESUMES');
    assert.equal(hit[0].entry.word, 'resume');
    assert.equal(hit[0].entry.inflectedFrom, 'RESUMES');
    assert.deepEqual(await local.searchHover('apples'), []);
    await local.searchHover('resumes');
    assert.deepEqual(await local.searchHover('books'), []);
    assert.deepEqual([...local.forms.keys()], ['r', 'b']);
});

test('English input works beside Japanese and skips programming identifiers', () => {
    assert.deepEqual(englishTarget('日本語 re', 6, true), { text: 're', start: 4, end: 6 });
    assert.equal(englishTarget('don’t', 3).text, 'don’t');
    assert.equal(englishTarget('item_value', 10, true), undefined);
    assert.equal(englishTarget('value2', 5, true), undefined);
});

test('local manifests and shards support ranked prefix and exact-cased homograph lookup', async t => {
    const root = await directory(t);
    await writeFile(path.join(root, 'manifest.json'), manifest);
    await writeFile(path.join(root, 'r.json.gz'), shard);
    const local = dictionary(root);
    assert.deepEqual((await local.search('RE')).map(hit => hit.match), ['resume', 'Resume']);
    assert.deepEqual((await local.search('Resume', true)).map(hit => hit.match), ['Resume', 'resume']);
    assert.deepEqual(await local.search('res', true), []);
    assert.deepEqual(await local.search('apple'), []);
    await writeFile(path.join(root, 'r.json.gz'), 'bad size');
    await assert.rejects(dictionary(root).search('re'), /size or SHA256/u);
});

test('HTTPS downloads the full dictionary in one progress operation and reuses it offline', async t => {
    const root = await directory(t);
    const source = 'https://example.test/release/manifest.json';
    const other = gzipSync(JSON.stringify([adapt({ name: 'apple', senses: [] }, 'a')]));
    const full = JSON.parse(manifest);
    full.shards.a = { size: other.length, sha256: digest(other) };
    const bytes = Buffer.from(JSON.stringify(full));
    const requests = fakeHttps(t, { '/release/manifest.json': bytes, '/release/r.json.gz': shard, '/release/a.json.gz': other });
    let operations = 0;
    const signal = new AbortController().signal;
    const options = { source, manifestHash: digest(bytes), withProgress: operation => {
        operations++;
        return operation(signal, () => {});
    } };
    const remote = dictionary(root, options);
    assert.deepEqual(requests, []);
    await remote.prepare();
    assert.deepEqual([...requests].sort(), ['/release/a.json.gz', '/release/manifest.json', '/release/r.json.gz']);
    assert.equal(operations, 1);
    const matches = await Promise.all([remote.search('re'), remote.search('resume', true)]);
    assert.equal(matches[0][0].entry.word, 'resume');
    assert.equal((await dictionary(root, options).search('re')).length, 2);
    assert.equal(requests.length, 3);
    assert.equal(operations, 1);
});

test('HTTPS rejects a mismatched manifest and same-sized corrupted shard', async t => {
    const root = await directory(t);
    const source = 'https://example.test/release/manifest.json';
    const badShard = Buffer.alloc(shard.length);
    fakeHttps(t, { '/release/manifest.json': manifest, '/release/r.json.gz': badShard });
    await assert.rejects(dictionary(root, { source, manifestHash: '0'.repeat(64) }).search('re'), /manifest failed SHA256/u);
    await assert.rejects(dictionary(root, { source }).search('re'), /failed integrity verification/u);
    assert.deepEqual(await readdir(path.join(root, 'english-dictionary')), [digest(manifest) + '.json']);
});

test('cancelling a shard stream removes partial files and prevents subsequent reads', async t => {
    const root = await directory(t);
    const source = 'https://example.test/release/manifest.json';
    const abort = new AbortController();
    fakeHttps(t, { '/release/manifest.json': manifest, '/release/r.json.gz': async function* () {
        yield shard.subarray(0, 2);
        abort.abort();
        yield shard.subarray(2);
    } });
    const remote = dictionary(root, {
        source, signal: abort.signal, withProgress: operation => operation(abort.signal, () => {})
    });
    await assert.rejects(remote.search('re'), { name: 'AbortError' });
    await assert.rejects(remote.search('re'), { name: 'AbortError' });
    assert.deepEqual(await readdir(path.join(root, 'english-dictionary')), [digest(manifest) + '.json']);
});

test('regional English IPA preserves alternatives and falls back to unlabelled phonetics', async t => {
    const { englishPhoneticLabel, writeEnglishDetails } = require('../lib/english-format');
    const root = await directory(t);
    await writeFile(path.join(root, 'manifest.json'), manifest);
    await writeFile(path.join(root, 'r.json.gz'), shard);
    await writeFile(path.join(root, 'pronunciations.json.gz'), gzipSync(JSON.stringify({
        resume: { BrE: ['/rɪˈzjuːm/'], AmE: ['/rɪˈzuːm/', '/rɪˈzjuːm/'] }
    })));
    const { mkdir, copyFile } = require('node:fs/promises');
    const pronunciationsDirectory = path.join(root, 'ipa');
    await mkdir(pronunciationsDirectory);
    await copyFile(path.join(root, 'pronunciations.json.gz'), path.join(pronunciationsDirectory, 'r.json.gz'));
    const [result] = await dictionary(root, { pronunciationsDirectory }).search('resume', true);
    assert.equal(englishPhoneticLabel(result.entry), 'BrE /rɪˈzjuːm/ · AmE /rɪˈzuːm/, /rɪˈzjuːm/');
    assert.equal(englishPhoneticLabel({ phonetic: '/a/' }), '/a/');
    assert.equal(englishPhoneticLabel({ pronunciations: { AmE: ['/a/'] } }), 'AmE /a/');
    const markdown = { value: '', appendText(text) { this.value += text; }, appendMarkdown(text) { this.value += text; } };
    writeEnglishDetails(markdown, result.entry, 1);
    assert.match(markdown.value, /BrE.*AmE[\s\S]*verb[\s\S]*Start again/u);
    assert.doesNotMatch(markdown.value, /\[rɪˈzjuːm\]/u);
});
