'use strict';

const prose = new Set(['plaintext', 'markdown', 'md', 'mdx', 'latex', 'tex', 'restructuredtext', 'asciidoc']);
const hashComments = new Set(['python', 'ruby', 'shellscript', 'powershell', 'yaml', 'r', 'perl']);
const slashComments = new Set(['java', 'javascript', 'typescript', 'javascriptreact', 'typescriptreact',
    'c', 'cpp', 'csharp', 'go', 'rust', 'swift', 'kotlin', 'scala', 'dart', 'php', 'jsonc']);

function inCommentOrString(document, position) {
    const language = document.languageId;
    const lineComment = hashComments.has(language) ? '#' : language === 'sql' ? '--'
        : slashComments.has(language) ? '//' : undefined;
    const block = ['html', 'xml'].includes(language) ? ['<!--', '-->']
        : slashComments.has(language) || language === 'sql' ? ['/*', '*/'] : undefined;
    let end;
    // Bound work on long documents. Carry multiline delimiters across nearby lines.
    for (let line = Math.max(0, position.line - 300); line <= position.line; line++) {
        const text = document.lineAt(line).text;
        const limit = line === position.line ? position.character : text.length;
        for (let i = 0; i < limit; i++) {
            const starts = marker => marker && i + marker.length <= limit && text.startsWith(marker, i);
            if (end) {
                if (end !== block?.[1] && text[i] === '\\') i++;
                else if (starts(end)) {
                    i += end.length - 1;
                    end = undefined;
                }
            } else if (starts(lineComment)) {
                if (line === position.line) return true;
                break;
            } else if (block && starts(block[0])) {
                end = block[1];
                i += block[0].length - 1;
            } else if (text[i] === '"' || text[i] === "'" || text[i] === '\x60') {
                end = text[i];
                if ((language === 'python' || language === 'java') && starts(end.repeat(3))) {
                    end = end.repeat(3);
                    i += 2;
                }
            }
        }
        if (line !== position.line && (end === '"' || end === "'")) end = undefined;
    }
    return Boolean(end);
}

function completionPolicy(mode, document, position, manual = false) {
    const code = !prose.has(document.languageId);
    const strict = code && mode === 'strict';
    if (!manual && (mode === 'manual' || (strict && !inCommentOrString(document, position)))) return undefined;
    return { lower: mode === 'low' || (code && mode === 'auto'), allowQuotes: strict || manual };
}

module.exports = { completionPolicy };
