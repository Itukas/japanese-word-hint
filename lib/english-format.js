'use strict';

const PART = /^(adv|adj|prep|conj|pron|interj|det|aux|vi|vt|v|n)\.?(?=\s|$)\s*/u;
const NUMBER = /^(\d{1,2})\s+(?=[\p{L}~[(])/u;
const GRAMMAR = /^\[([A-Z][A-Za-z., /]*?)\]\s*/u;
const TRANSLATION = /^([A-Za-z][\s\S]*?)\s+([\p{Script=Han}（【][\s\S]*)$/u;

function numberedSections(text) {
    const first = NUMBER.exec(text);
    if (!first) return [{ text }];
    const sections = [];
    let number = Number(first[1]);
    let start = first[0].length;
    for (const match of text.matchAll(/[.!?。！？]\s+(\d{1,2})\s+(?=[\p{L}~[(])/gu)) {
        if (Number(match[1]) !== number + 1) continue;
        sections.push({ number, text: text.slice(start, match.index + 1).trim() });
        number++;
        start = match.index + match[0].length;
    }
    sections.push({ number, text: text.slice(start).trim() });
    return sections;
}

function formatSense(desc) {
    const text = desc.trim();
    const part = PART.exec(text);
    return numberedSections(part ? text.slice(part[0].length) : text).map(section => {
        const grammar = GRAMMAR.exec(section.text);
        const body = grammar ? section.text.slice(grammar[0].length) : section.text;
        const [lead, ...examples] = body.split(/\s+\*\s+/u);
        // In bilingual entries a colon after the Chinese gloss often introduces the first example.
        const boundary = /(?<=[\p{Script=Han}）)\]】])[:：]\s+(?=[A-Za-z'“‘\x60(])/u.exec(lead);
        let definition = lead;
        if (boundary) {
            definition = lead.slice(0, boundary.index);
            examples.unshift(lead.slice(boundary.index + boundary[0].length));
        }
        // A final parenthesized qualifier can mark the end of a tilde construction.
        const pattern = /^(~.*?\((?:together|up|down|on|off|in|out)(?:\/(?:together|up|down|on|off|in|out))*\))\s+(?=[a-z][a-z]+\s)/u.exec(definition);
        if (pattern) definition = definition.slice(pattern[0].length);
        const bilingual = TRANSLATION.exec(definition);
        return {
            heading: [part?.[1], section.number].filter(Boolean).join(' '),
            grammar: grammar?.[0].trim(),
            pattern: pattern?.[1],
            definition: bilingual?.[1] ?? definition,
            translation: bilingual?.[2],
            examples: examples.map(example => {
                const split = TRANSLATION.exec(example);
                return split ? [split[1], split[2]] : [example];
            })
        };
    });
}

function englishPronunciations(entry) {
    return ['BrE', 'AmE'].flatMap(label => {
        const variants = entry.pronunciations?.[label];
        return variants?.length ? [label + ' ' + variants.join(', ')] : [];
    });
}

function englishPhoneticLabel(entry) {
    return englishPronunciations(entry).join(' · ') || entry.phonetic;
}

function writeEnglishDetails(markdown, entry, limit) {
    const { set, senses } = entry.english;
    const paragraph = () => { if (markdown.value) markdown.appendMarkdown('\n\n'); };
    const line = text => {
        markdown.appendMarkdown('  \n');
        markdown.appendText(text);
    };
    const regional = englishPronunciations(entry);
    if (regional.length) {
        paragraph();
        markdown.appendText(regional.join(' · '));
    }
    // Keep grammar from the original header when regional IPA replaces its generic IPA.
    const header = regional.length && entry.phonetic
        ? set.replace(/^\s*(?:\[[^\]\r\n]+\]|\/[^/\r\n]+\/)\s*,?\s*/u, '') : set;
    if (header) {
        paragraph();
        const parts = header.split(/,\s+(?=(?:vi|vt|v|n|adj|adv|prep|pron|conj|interj)\.,)/u);
        markdown.appendText(parts[0].replace(/^(\[[^\]]+\]),\s*$/u, '$1'));
        for (const part of parts.slice(1)) line(part);
    }
    for (const { desc, usage } of senses.slice(0, limit)) {
        if (desc) {
            for (const section of formatSense(desc)) {
                paragraph();
                const { heading, grammar, pattern, definition, translation, examples } = section;
                if (heading) {
                    markdown.appendMarkdown('**');
                    markdown.appendText(heading);
                    markdown.appendMarkdown('**');
                    if (grammar) markdown.appendText(' ' + grammar);
                } else if (grammar) {
                    markdown.appendText(grammar);
                }
                const details = [pattern, definition, translation].filter(Boolean);
                if (heading || grammar) {
                    for (const detail of details) line(detail);
                } else if (details.length) {
                    markdown.appendText(details[0]);
                    for (const detail of details.slice(1)) line(detail);
                }
                if (examples.length) {
                    markdown.appendMarkdown('\n\n');
                    for (const [example, translated] of examples) {
                        markdown.appendMarkdown('- ');
                        markdown.appendText(example);
                        if (translated) {
                            markdown.appendMarkdown('  \n  ');
                            markdown.appendText(translated);
                        }
                        markdown.appendMarkdown('\n');
                    }
                }
            }
        }
        if (usage) {
            paragraph();
            markdown.appendText(usage);
        }
    }
}

module.exports = { englishPhoneticLabel, formatSense, writeEnglishDetails };
