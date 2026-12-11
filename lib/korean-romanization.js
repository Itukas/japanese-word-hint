'use strict';

const INITIAL = ['g', 'kk', 'n', 'd', 'tt', 'r', 'm', 'b', 'pp', 's', 'ss', '', 'j', 'jj', 'ch', 'k', 't', 'p', 'h'];
const MEDIAL = ['a', 'ae', 'ya', 'yae', 'eo', 'e', 'yeo', 'ye', 'o', 'wa', 'wae', 'oe', 'yo', 'u', 'wo', 'we', 'wi', 'yu', 'eu', 'ui', 'i'];
const FINAL = ['', 'k', 'k', 'k', 'n', 'n', 'n', 't', 'l', 'k', 'm', 'l', 'l', 'l', 'p', 'l', 'm', 'p', 'p', 't', 't', 'ng', 't', 't', 'k', 't', 'p', 't'];

function romanize(text) {
    if (!/^[가-힣]+$/u.test(text)) return undefined;
    return [...text].map(char => {
        const code = char.charCodeAt(0) - 0xac00;
        return INITIAL[Math.floor(code / 588)] + MEDIAL[Math.floor(code / 28) % 21] + FINAL[code % 28];
    }).join('');
}

function romanizePronunciation(pronunciation) {
    if (typeof pronunciation !== 'string') return undefined;
    const alternatives = pronunciation.normalize('NFKC').replace(/[:ː]/gu, '').trim().split(/\s*\/\s*/u);
    const transcriptions = alternatives.map(alternative => {
        if (/^[\u1161-\u1175]$/u.test(alternative)) {
            return MEDIAL[alternative.charCodeAt(0) - 0x1161];
        }
        const words = alternative.split(/\s+/u).map(romanize);
        return words.every(Boolean) ? words.join(' ') : undefined;
    });
    return transcriptions.every(Boolean) ? [...new Set(transcriptions)].join(' / ') : undefined;
}

module.exports = { romanize, romanizePronunciation };
