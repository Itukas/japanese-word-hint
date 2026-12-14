'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { completionPolicy } = require('../lib/completion-policy');
const { shouldSuppress } = require('../lib/context');

function policy(languageId, source, mode = 'auto', manual = false) {
    const lines = source.split('\n');
    const document = { languageId, lineAt: line => ({ text: lines[line] }) };
    return completionPolicy(mode, document, { line: lines.length - 1, character: lines.at(-1).length }, manual);
}

test('automatic priority respects prose and explicit overrides', () => {
    for (const lang of ['java', 'python', 'javascript', 'sql']) {
        assert.ok(policy(lang, 'pri').lower);
        assert.equal(policy(lang, 'pri', 'normal').lower, false);
    }
    for (const lang of ['markdown', 'plaintext', 'latex']) {
        assert.equal(policy(lang, 'pri').lower, false);
        assert.ok(policy(lang, 'pri', 'low').lower);
    }
    assert.equal(policy('java', 'pub', 'manual'), undefined);
    assert.ok(policy('java', 'pub', 'manual', true));
});

test('strict recognizes Java and Python comments, escaped quotes and multiline strings', () => {
    for (const [lang, source] of [['java', 'pub'], ['python', 'pri'], ['java', 'String s = "//"; pri'],
        ['python', 's = "#"\npri'], ['java', '/* test */ pub'], ['python', 'x = 4 // pri']]) {
        assert.equal(policy(lang, source, 'strict'), undefined);
        assert.ok(policy(lang, source, 'strict', true));
    }
    for (const [lang, source] of [['java', '// pri'], ['java', '/*\n * pri'], ['python', '# pri'],
        ['python', '"""doc\npri'], ['java', 'String s = "a \\" pri'], ['python', "s = 'pri"]]) {
        assert.ok(policy(lang, source, 'strict').allowQuotes);
    }
    assert.ok(shouldSuppress({ lineText: 'https://example.org', character: 19, allowQuotes: true }));
});

test('single-quoted code leaves delimiters outside the replacement range', () => {
    const { completionPrefixes } = require('../lib/input');
    const config = { romajiEnabled: true, minPrefixLength: 1 };
    assert.deepEqual(completionPrefixes("x = 'tabe", 9, config), ['tabe']);
    assert.deepEqual(completionPrefixes("shin'ya", 7, config), ["shin'ya"]);
});
