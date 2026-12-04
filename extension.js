'use strict';

const path = require('node:path');
const vscode = require('vscode');
const { shouldSuppress } = require('./lib/context');
const { Dictionary, lookupKey, ROMAJI } = require('./lib/dictionary');
const { completionPrefixes, lookupTargets } = require('./lib/input');
const { conjugations } = require('./lib/conjugations');

const SECTION = 'japaneseWordHint';
const LANGUAGES = ['markdown', 'latex', 'plaintext'];
const MEANING_LABELS = { jp: 'JP', zh: 'CN', en: 'EN' };
const dictionary = new Dictionary(path.join(__dirname, 'dictionary', 'runtime'));

function settings(uri) {
    const config = vscode.workspace.getConfiguration(SECTION, uri);
    const words = key => {
        const value = config.get(key, []);
        return Array.isArray(value) ? value.filter(item => typeof item === 'string' && item.trim()).map(item => item.trim()) : [];
    };
    const bounded = (key, fallback, max) => {
        const value = config.get(key);
        return Number.isInteger(value) && value >= 1 ? Math.min(value, max) : fallback;
    };
    const meaningLimit = (key, fallback) => {
        const value = config.get(key, fallback);
        if (!Number.isInteger(value) || value < 0) return fallback;
        return value === 0 ? Infinity : value;
    };
    const languages = config.get('languages', LANGUAGES);
    const selected = config.get('meaningLanguages', Object.keys(MEANING_LABELS));
    return {
        enabled: config.get('enabled', true),
        completionEnabled: config.get('completionEnabled', true),
        hoverEnabled: config.get('hoverEnabled', true),
        romajiEnabled: config.get('romajiEnabled', true),
        showConjugations: config.get('showConjugations', false),
        languages: Array.isArray(languages) ? languages : LANGUAGES,
        meanings: Array.isArray(selected) ? [...new Set(selected)].filter(key => Object.hasOwn(MEANING_LABELS, key)) : Object.keys(MEANING_LABELS),
        completionMeaningLimit: meaningLimit('completionMeaningLimit', 1),
        hoverMeaningLimit: meaningLimit('hoverMeaningLimit', 6),
        minPrefixLength: bounded('minPrefixLength', 2, 10),
        maxResults: bounded('maxResults', 100, 1000),
        userWords: [...new Set(words('userWords'))],
        ignoredWords: new Set(words('ignoredWords').map(lookupKey))
    };
}

function excluded(document, position, lineText) {
    return shouldSuppress({
        lineText, character: position.character, languageId: document.languageId,
        lineIndex: position.line, lineAt: index => document.lineAt(index).text
    });
}

function shortened(text, limit) {
    return text.length > limit ? text.slice(0, limit).trimEnd() + '…' : text;
}

function readingAndPos(entry) {
    const kana = entry.reading === entry.word ? undefined : entry.reading;
    const reading = [kana, entry.romaji].filter(Boolean).join(' / ');
    return [reading, entry.pos?.join('・')].filter(Boolean).join(' · ');
}

function writeMeaningsAndExample(markdown, entry, languages, limit, chars) {
    const example = entry.id && languages.length
        ? require('./dictionary/examples.json').entries[entry.id]
        : undefined;
    if (example) {
        if (markdown.value) markdown.appendMarkdown('\n\n');
        markdown.appendText(example.text);
    }

    let separateFromHeading = !example;
    for (const language of languages) {
        const definitions = entry['meaning_' + language];
        if (!definitions?.length) continue;
        if (markdown.value) markdown.appendMarkdown(separateFromHeading ? '\n\n' : '  \n');
        markdown.appendMarkdown('**' + MEANING_LABELS[language] + '** ');
        markdown.appendText(definitions.slice(0, limit).map(value => shortened(value, chars)).join(' · '));
        separateFromHeading = false;
    }
}

function writeConjugations(markdown, entry, config) {
    if (!config.showConjugations) return;
    const forms = conjugations(entry);
    if (!forms.length) return;
    if (markdown.value) markdown.appendMarkdown('\n\n');
    for (const [index, [label, form]] of forms.entries()) {
        if (index) markdown.appendMarkdown('  \n');
        markdown.appendMarkdown('**' + label + '：**');
        markdown.appendText(form);
    }
}

function writeEntry(markdown, entry, config, full = false) {
    markdown.appendMarkdown('**');
    markdown.appendText(entry.word);
    markdown.appendMarkdown('**');
    const detail = readingAndPos(entry);
    if (detail) {
        markdown.appendMarkdown('  \n');
        markdown.appendText(detail);
    }
    if (entry.userWord) {
        markdown.appendMarkdown('\n\n');
        markdown.appendText('个人词表');
    }
    writeMeaningsAndExample(markdown, entry, config.meanings, full ? Infinity : config.hoverMeaningLimit, full ? Infinity : 600);
    writeConjugations(markdown, entry, config);
}

function userEntry(word) {
    return { word, userWord: true };
}

async function completions(document, position, token) {
    const config = settings(document.uri);
    if (!config.enabled || !config.completionEnabled || !config.languages.includes(document.languageId)) return [];
    const line = document.lineAt(position).text;
    if (excluded(document, position, line)) return [];

    for (const prefix of completionPrefixes(line, position.character, config)) {
        if (token.isCancellationRequested) return [];
        const key = lookupKey(prefix);
        const matches = await dictionary.search(prefix);
        if (token.isCancellationRequested) return [];
        const userMatches = config.userWords
            .filter(word => lookupKey(word).startsWith(key) && !config.ignoredWords.has(lookupKey(word)))
            .map(word => ({ entry: userEntry(word), match: word }));
        const userKeys = new Set(userMatches.map(({ entry }) => lookupKey(entry.word)));
        const entries = [...userMatches, ...matches.filter(({ entry }) =>
            !config.ignoredWords.has(key) && !config.ignoredWords.has(lookupKey(entry.word)) && !userKeys.has(lookupKey(entry.word))
        )];
        if (!entries.length) continue;

        const range = new vscode.Range(position.translate(0, -prefix.length), position);
        const items = entries.slice(0, config.maxResults).map(({ entry, match }, index) => {
            const label = { label: entry.word, description: entry.reading === entry.word ? undefined : entry.reading };
            const item = new vscode.CompletionItem(label, vscode.CompletionItemKind.Text);
            const documentation = new vscode.MarkdownString();
            if (entry.userWord) documentation.appendText('个人词表');
            writeMeaningsAndExample(documentation, entry, config.meanings, config.completionMeaningLimit, 400);
            writeConjugations(documentation, entry, config);
            if (documentation.value) item.documentation = documentation;
            item.detail = readingAndPos(entry);
            const matchKey = lookupKey(match);
            item.filterText = matchKey.startsWith(key) ? prefix + matchKey.slice(key.length) : prefix;
            item.insertText = entry.word;
            item.range = range;
            item.sortText = String(index).padStart(4, '0');
            return item;
        });
        // More typed letters can resolve an alternate romanization to a different kana lookup.
        return new vscode.CompletionList(items, ROMAJI.test(key) || entries.length > config.maxResults);
    }
    // VS Code retries after more characters have been entered.
    return new vscode.CompletionList([], true);
}

async function findNear(document, position, config, token) {
    const line = document.lineAt(position).text;
    if (excluded(document, position, line)) return undefined;
    for (const target of lookupTargets(line, position.character, config.romajiEnabled)) {
        if (token?.isCancellationRequested) return undefined;
        const key = lookupKey(target.text);
        if (config.ignoredWords.has(key)) continue;
        const matches = await dictionary.search(target.text, true);
        if (token?.isCancellationRequested) return undefined;
        const entries = matches.map(({ entry }) => entry).filter(entry => !config.ignoredWords.has(lookupKey(entry.word)));
        const custom = config.userWords.find(word => lookupKey(word) === key);
        if (!entries.length && custom) entries.push(userEntry(custom));
        if (entries.length) return { entries, target };
    }
    return undefined;
}

async function activate(context) {
    // Match language-specific providers at the same priority, so their suggestions
    // do not prevent this provider from running. Settings still gate each request.
    const completionSelector = [...await vscode.languages.getLanguages(), '*'];
    const output = vscode.window.createOutputChannel('Japanese Word Hint');
    context.subscriptions.push(output);
    const report = (operation, error) => output.appendLine(operation + '\n' + (error.stack || String(error)));
    const syncMenu = () => {
        const editor = vscode.window.activeTextEditor;
        const config = settings(editor?.document.uri);
        return vscode.commands.executeCommand('setContext', SECTION + '.activeLanguage',
            Boolean(editor && config.enabled && config.languages.includes(editor.document.languageId)));
    };
    const updateActive = () => void syncMenu().then(undefined, error => report('更新菜单失败', error));
    updateActive();

    async function updateWords(key) {
        const editor = vscode.window.activeTextEditor;
        if (!editor) return;
        const position = editor.selection.active;
        const line = editor.document.lineAt(position).text;
        const config = settings(editor.document.uri);
        if (excluded(editor.document, position, line)) return;
        const targets = lookupTargets(line, position.character, config.romajiEnabled);
        const word = editor.selection.isEmpty
            ? targets.at(-1)?.text
            : editor.document.getText(editor.selection).trim();
        if (!word || /[\r\n]/u.test(word)) return vscode.window.showInformationMessage('请先把光标放在一个单词上。');
        const global = vscode.workspace.getConfiguration(SECTION);
        const stored = global.inspect(key)?.globalValue;
        const values = Array.isArray(stored) ? stored : [];
        if (!values.some(item => typeof item === 'string' && lookupKey(item) === lookupKey(word))) {
            await global.update(key, [...values, word], vscode.ConfigurationTarget.Global);
        }
        return vscode.window.showInformationMessage((key === 'userWords' ? '已添加 ' : '已忽略 ') + word);
    }

    async function showFull() {
        const editor = vscode.window.activeTextEditor;
        if (!editor) return;
        const { document, selection } = editor;
        const config = settings(document.uri);
        const hit = await findNear(document, selection.active, config);
        if (!hit) return vscode.window.showInformationMessage('光标附近没有找到词条。');
        const markdown = new vscode.MarkdownString();
        hit.entries.forEach((entry, index) => {
            if (index) markdown.appendMarkdown('\n\n---\n\n');
            writeEntry(markdown, entry, config, true);
        });
        const page = await vscode.workspace.openTextDocument({ language: 'markdown', content: markdown.value });
        await vscode.window.showTextDocument(page, { preview: true });
    }

    context.subscriptions.push(
        vscode.window.onDidChangeActiveTextEditor(updateActive),
        vscode.workspace.onDidChangeConfiguration(event => {
            if (event.affectsConfiguration(SECTION)) updateActive();
        }),
        vscode.languages.registerCompletionItemProvider(completionSelector, {
            async provideCompletionItems(document, position, token) {
                try {
                    return await completions(document, position, token);
                } catch (error) {
                    report('补全失败', error);
                    return [];
                }
            }
        }),
        vscode.languages.registerHoverProvider('*', {
            async provideHover(document, position, token) {
                try {
                    const config = settings(document.uri);
                    if (!config.enabled || !config.hoverEnabled || !config.languages.includes(document.languageId)) return undefined;
                    const hit = await findNear(document, position, config, token);
                    if (!hit) return undefined;
                    const markdown = new vscode.MarkdownString();
                    hit.entries.slice(0, 3).forEach((entry, index) => {
                        if (index) markdown.appendMarkdown('\n\n---\n\n');
                        writeEntry(markdown, entry, config);
                    });
                    if (hit.entries.length > 3) {
                        markdown.appendMarkdown('\n\n');
                        markdown.appendText('还有其他同形或同音词。可从右键菜单查看完整词条。');
                    }
                    return new vscode.Hover(markdown, new vscode.Range(position.line, hit.target.start, position.line, hit.target.end));
                } catch (error) {
                    report('悬停释义失败', error);
                    return undefined;
                }
            }
        }),
        vscode.commands.registerCommand(SECTION + '.addUserWord', () => updateWords('userWords')),
        vscode.commands.registerCommand(SECTION + '.ignoreWord', () => updateWords('ignoredWords')),
        vscode.commands.registerCommand(SECTION + '.showFullEntry', showFull)
    );
}

module.exports = { activate };
