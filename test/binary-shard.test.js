'use strict';

const assert = require('node:assert/strict');
const { mkdtemp, readFile, rm, writeFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const { BinaryShard } = require('../lib/binary-shard');

test('top candidates retain row and alias order and backfill filtered results', async () => {
    const rows = Array.from({ length: 48 }, (_, i) => ({
        entry: { id: String(i), word: 'word' + i, gloss: ['full detail'] },
        keys: [['zoo' + i, 'first'], ['za' + i, 'second'], ['za' + i, 'duplicate']]
    }));
    const shard = new BinaryShard(rows);
    for (const limit of [1, 20, 21, 30]) {
        const options = { compact: true, limit, accept: entry => Number(entry.id) >= 12 };
        const selected = await shard.search('z', false, options);
        assert.deepEqual(selected.map(item => item.entry.id), rows.slice(12, 12 + limit).map(row => row.entry.id));
        assert.ok(selected.every(item => item.match === 'first'));
        assert.equal(selected[0].entry.gloss, undefined);
        assert.deepEqual(await selected[0].resolve(), rows[12].entry);
    }
    const exact = await shard.search('za23', true);
    assert.deepEqual(exact, [{ entry: rows[23].entry, match: 'second' }]);
    assert.deepEqual(await shard.search('za23', false, { cancelled: { isCancellationRequested: true } }), []);
});

test('disk blocks resolve by offset and reject damaged contents and indexes', async t => {
    const directory = await mkdtemp(path.join(tmpdir(), 'jwh-binary-test-'));
    t.after(() => rm(directory, { recursive: true, force: true }));
    const details = path.join(directory, 'details');
    const index = path.join(directory, 'index');
    const entry = { word: '한글', korean: { pronunciation: '한글', senses: ['글'.repeat(30000)] } };
    const shard = new BinaryShard([
        { entry: { word: '한' }, keys: [['한', '한']] },
        { entry, keys: [['한글', '한글']] },
        { entry: { word: '𠮷' }, keys: [['𠮷', '𠮷']] }
    ]);
    await shard.storeDetails(details);
    const saved = await shard.saveIndex(index);
    const loaded = await BinaryShard.readIndex(saved);
    assert.deepEqual(await loaded.search('한글', true), [{ match: '한글', entry }]);
    assert.equal((await loaded.search('𠮷', true))[0].entry.word, '𠮷');
    const candidates = await loaded.search('한글', false, { compact: true, limit: 1 });
    assert.deepEqual(await candidates[0].resolve(), entry);
    const bytes = await readFile(details);
    bytes[loaded.blocks[1].position] ^= 1;
    await writeFile(details, bytes);
    await assert.rejects(candidates[0].resolve(), /SHA256/u);
    await writeFile(index, Buffer.from('broken'));
    await assert.rejects(BinaryShard.readIndex(saved), /SHA256/u);
});
