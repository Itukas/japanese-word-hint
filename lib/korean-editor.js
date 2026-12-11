'use strict';

const { englishTarget } = require('./input');
const { koreanKey } = require('./korean-dictionary');
const { romanizePronunciation } = require('./korean-romanization');

const TOKEN = /-?\p{Script=Hangul}+/gu;
const HAS_SYLLABLE = /[가-힣]/u;

function koreanTarget(line, position, completion, roman) {
    const text = completion ? line.slice(0, position) : line;
    const matches = [...text.matchAll(TOKEN)];
    const candidate = matches.find(({ 0: word, index }) => index <= position && position < index + word.length)
        ?? matches.find(({ 0: word, index }) => index + word.length === position);
    const romanTarget = roman && englishTarget(line, position, completion);
    if (romanTarget && /^[a-z]{2,}$/u.test(koreanKey(romanTarget.text)) &&
        (!candidate || romanTarget.start === position)) return { ...romanTarget, roman: true };
    if (!candidate || !HAS_SYLLABLE.test(koreanKey(candidate[0]))) return undefined;
    return { text: candidate[0], start: candidate.index, end: candidate.index + candidate[0].length, roman: false };
}

function koreanPronunciationLabel(pronunciation) {
    if (!pronunciation) return undefined;
    const roman = romanizePronunciation(pronunciation);
    return roman ? pronunciation + ' · ' + roman : pronunciation;
}

function writeKoreanDetails(markdown, entry, config, limit, examples, t) {
    const { pronunciation, pos, senses, forms } = entry.korean;
    const info = [entry.homograph ? '#' + entry.homograph : '', koreanPronunciationLabel(pronunciation), pos].filter(Boolean);
    if (info.length) {
        markdown.appendMarkdown('  \n');
        markdown.appendText(info.join(' · '));
    }
    if (config.koreanMeanings.length) {
        for (const [index, sense] of senses.slice(0, limit).entries()) {
            markdown.appendMarkdown('\n\n**' + (index + 1) + '.**');
            for (const language of config.koreanMeanings) {
                const text = sense.meanings[language];
                if (!text?.length) continue;
                markdown.appendMarkdown('  \n**' + language.toUpperCase() + '** ');
                markdown.appendText(text.filter(Boolean).join(' · '));
            }
            if (examples && sense.examples?.length) {
                markdown.appendMarkdown('  \n');
                markdown.appendText(t('Examples') + ' — ' + sense.examples.join(' / '));
            }
        }
    }
    if (config.koreanShowConjugations && forms?.length) {
        markdown.appendMarkdown('\n\n');
        markdown.appendText(t('Dictionary forms') + ' — ' + forms.join(' · '));
    }
    if (examples) {
        markdown.appendMarkdown('\n\n[KRDICT · CC BY-SA 2.0 KR](https://krdict.korean.go.kr/) · ' +
            '[basickorean-vocab](https://github.com/basickorean/basickorean-vocab) · ' +
            '[License](https://creativecommons.org/licenses/by-sa/2.0/kr/)');
    }
}

module.exports = { koreanTarget, koreanPronunciationLabel, writeKoreanDetails };
