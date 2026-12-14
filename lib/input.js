'use strict';

const { JAPANESE, ROMAJI, normalize } = require('./dictionary');

const TOKEN = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー々〆\u3099\u309a\uff9e\uff9f]+|[A-Za-zＡ-Ｚａ-ｚāīūēōĀĪŪĒŌ\u0304'’-]+/gu;
const ENGLISH_TOKEN = /\p{Script=Latin}[\p{Script=Latin}\p{Mark}]*(?:['’-]\p{Script=Latin}[\p{Script=Latin}\p{Mark}]*)*['’-]?/gu;
const segmenter = new Intl.Segmenter('ja', { granularity: 'word' });

function eligible(text, allowRomaji) {
    const value = normalize(text);
    return JAPANESE.test(value) || (allowRomaji && ROMAJI.test(value) && /[a-zāīūēō]/u.test(value));
}

function completionPrefixes(line, position, options) {
    const before = line.slice(0, position);
    const match = [...before.matchAll(TOKEN)].at(-1);
    if (!match || match.index + match[0].length !== position) return [];
    const text = match[0].replace(/^'+/u, '');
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

function englishTarget(line, position, completion = false) {
    const text = completion ? line.slice(0, position) : line;
    const matches = [...text.matchAll(ENGLISH_TOKEN)];
    const match = completion ? matches.at(-1)
        : matches.find(item => item.index <= position && position < item.index + item[0].length)
            ?? matches.find(item => item.index + item[0].length === position);
    if (!match) return undefined;
    const start = match.index;
    const end = start + match[0].length;
    if (completion && end !== position) return undefined;
    // An identifier containing a digit, underscore or dollar sign is not a dictionary word.
    if (/[\d_$]/u.test(line[start - 1] ?? '') || /[\d_$]/u.test(line[end] ?? '')) return undefined;
    return { text: match[0], start, end };
}

module.exports = { completionPrefixes, lookupTargets, englishTarget };
