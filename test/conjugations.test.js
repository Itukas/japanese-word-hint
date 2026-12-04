'use strict';

const assert = require('node:assert/strict');
const path = require('node:path');
const test = require('node:test');
const { Dictionary } = require('../lib/dictionary');
const { conjugations } = require('../lib/conjugations');

const dictionary = new Dictionary(path.join(__dirname, '../dictionary/runtime'));

async function forms(word, reading) {
    const match = (await dictionary.search(word, true)).find(({ entry }) =>
        entry.word === word && (!reading || reading === entry.reading)
    );
    assert.ok(match, word);
    return Object.fromEntries(conjugations(match.entry));
}

test('conjugate modern verbs using their dictionary classes', async () => {
    const eat = await forms('食べる');
    assert.equal(eat.辞書形, '食べる');
    assert.equal(eat.使役形, '食べさせる');
    assert.equal(eat.使役受身形, '食べさせられる');
    assert.equal(eat.可能形, '食べられる');

    const repeat = await forms('繰り返す');
    assert.equal(repeat.て形, '繰り返して');
    assert.equal(repeat.可能形, '繰り返せる');
    assert.equal(repeat.使役形, '繰り返させる');

    const mixed = await forms('混じる', 'まじる');
    assert.equal(mixed.て形, '混じって');
    assert.equal((await forms('混じる', 'こんじる')).て形, '混じて');
});

test('handle irregular verbs and nouns that take suru', async () => {
    const go = await forms('行く');
    assert.equal(go.て形, '行って');
    assert.equal(go.た形, '行った');
    assert.equal(go.使役形, '行かせる');
    assert.equal((await forms('来る', 'くる')).使役形, '来させる');
    assert.equal((await forms('為る')).可能形, 'できる');
    assert.equal((await forms('勉強')).辞書形, '勉強する');
    assert.equal((await forms('下さる')).ます形, '下さいます');
    assert.equal((await forms('有る')).ない形, 'ない');
    assert.equal((await forms('呉れる')).命令形, '呉れ');
    assert.deepEqual(await forms('信ずる'), {});
});

test('include forms appropriate for i and na adjectives and skip ordinary nouns', async () => {
    const good = await forms('いい');
    assert.equal(good.ない形, 'よくない');
    assert.equal(good.過去形, 'よかった');
    assert.equal(good.使役形, undefined);
    assert.equal((await forms('達者')).な形, '達者な');
    assert.equal((await forms('達者')).ば形, undefined);
    assert.deepEqual(await forms('猫'), {});
});
