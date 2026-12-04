'use strict';

const { JAPANESE, ROMAJI, normalize } = require('./dictionary');

const TOKEN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々〆\u3099\u309a\uff9e\uff9f]+|[A-Za-zＡ-Ｚａ-ｚāīūēōĀĪŪĒŌ\u0304'’-]+/gu;
const segmenter = new Intl.Segmenter('ja', { granularity: 'word' });

function eligible(text, allowRomaji) {
    const value = normalize(text);
    return JAPANESE.test(value) || (allowRomaji && ROMAJI.test(value) && /[a-zāīūēō]/u.test(value));
}

function completionPrefixes(line, position, options) {
    const before = line.slice(0, position);
    const match = [...before.matchAll(TOKEN)].at(-1);
    if (!match || match.index + match[0].length !== position) return [];
    const text = match[0];
    if (!eligible(text, options.romajiEnabled)) return [];

    const prefixes = [text];
    if (JAPANESE.test(text)) {
        for (const { index } of segmenter.segment(text)) {
            if (index > 0) prefixes.push(text.slice(index));
        }
    }
    return prefixes.filter(prefix => [...prefix].length >= options.minPrefixLength);
}

function lookupTargets(line, position, allowRomaji) {
    const matches = [...line.matchAll(TOKEN)];
    const match = matches.find(item => item.index <= position && position < item.index + item[0].length)
        ?? matches.find(item => item.index + item[0].length === position);
    if (!match || !eligible(match[0], allowRomaji)) return [];

    const [text] = match;
    const start = match.index;
    const whole = { text, start, end: start + text.length };
    if (!JAPANESE.test(text)) return [whole];
    const offset = Math.min(position - start, text.length - 1);
    const segment = segmenter.segment(text).containing(offset);
    if (!segment || segment.segment === text) return [whole];
    const word = { text: segment.segment, start: start + segment.index, end: start + segment.index + segment.segment.length };
    return [whole, word];
}

module.exports = { completionPrefixes, lookupTargets };
