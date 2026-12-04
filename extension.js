'use strict';

const path = require('node:path');
const { stat } = require('node:fs/promises');
const vscode = require('vscode');
const { shouldSuppress } = require('./lib/context');
const { Dictionary, lookupKey, ROMAJI } = require('./lib/dictionary');
const { completionPrefixes, lookupTargets } = require('./lib/input');
const { conjugations } = require('./lib/conjugations');
const { cacheDirectory, readInstalled, installDictionary, readTraditional, installTraditional } = require('./lib/dictionary-install');
const { japanesePos } = require('./lib/part-of-speech');

const SECTION = 'japaneseWordHint';
const LANGUAGES = ['markdown', 'latex', 'plaintext'];
const MEANING_LABELS = { jp: 'JP', zh: 'CN', 'zh-tw': 'TW', en: 'EN' };
const DEFAULT_MEANINGS = ['jp', 'zh', 'en'];
const { t } = vscode.l10n;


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
    const selected = config.get('meaningLanguages', DEFAULT_MEANINGS);
    return {
        enabled: config.get('enabled', true),
        completionEnabled: config.get('completionEnabled', true),
        hoverEnabled: config.get('hoverEnabled', true),
        romajiEnabled: config.get('romajiEnabled', true),
        showConjugations: config.get('showConjugations', false),
        languages: Array.isArray(languages) ? languages : LANGUAGES,
        meanings: Array.isArray(selected) ? [...new Set(selected)].filter(key => Object.hasOwn(MEANING_LABELS, key)) : DEFAULT_MEANINGS,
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
    return [reading, entry.pos?.map(japanesePos).join('・')].filter(Boolean).join(' · ');
}

function writeMeaningsAndExample(markdown, entry, examples, traditional, languages, limit, chars) {
    const example = entry.id && languages.length ? examples[entry.id] : undefined;
    if (example) {
        if (markdown.value) markdown.appendMarkdown('\n\n');
        markdown.appendText(example.text);
    }

    let separateFromHeading = true;
    for (const language of languages) {
        const definitions = language === 'zh-tw' ? traditional?.[entry.id] : entry['meaning_' + language];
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
        markdown.appendMarkdown('**' + label + '**：');
        markdown.appendText(form);
    }
}

function writeEntry(markdown, entry, examples, traditional, config, full = false) {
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
        markdown.appendText(t('Personal dictionary'));
    }
    writeMeaningsAndExample(markdown, entry, examples, traditional, config.meanings, full ? Infinity : config.hoverMeaningLimit, full ? Infinity : 600);
    writeConjugations(markdown, entry, config);
}

function userEntry(word) {
    return { word, userWord: true };
}

async function completions(document, position, token, { dictionary, examples }, traditional) {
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
            if (entry.userWord) documentation.appendText(t('Personal dictionary'));
            writeMeaningsAndExample(documentation, entry, examples, traditional, config.meanings, config.completionMeaningLimit, 400);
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

async function findNear(document, position, config, dictionary, token) {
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
    let resources;
    let pending;
    let attempted = false;
    const activeDownloads = new Set();
    let traditional;
    let traditionalPending;
    let traditionalAttempted = false;
    const bundledDirectory = path.join(__dirname, 'dictionary');
    const storage = context.globalStorageUri.fsPath;

    async function prepareDictionary() {
        if (await stat(path.join(bundledDirectory, 'runtime', 'manifest.json')).then(() => true, error => {
            if (error.code === 'ENOENT') return false;
            throw error;
        })) {
            return { directory: bundledDirectory, examples: await readInstalled(bundledDirectory) };
        }

        const directory = cacheDirectory(storage);
        try {
            return { directory, examples: await readInstalled(directory) };
        } catch (error) {
            if (error.code !== 'ENOENT') throw error;
        }

        return withDownload(
            t('Japanese Word Hint is downloading the offline dictionary (about 84 MB).'),
            installDictionary
        );
    }

    function withDownload(title, install) {
        return vscode.window.withProgress({ location: vscode.ProgressLocation.Notification, title, cancellable: true },
            async (progress, token) => {
                const abort = new AbortController();
                activeDownloads.add(abort);
                const cancellation = token.onCancellationRequested(() => abort.abort());
                if (token.isCancellationRequested) abort.abort();
                try {
                    return await install(storage, abort.signal, update => progress.report(update),
                        () => progress.report({ message: t('Verifying and unpacking the dictionary') }));
                } finally {
                    activeDownloads.delete(abort);
                    cancellation.dispose();
                }
            });
    }

    function handleDownloadFailure(operation, message, retry) {
        return error => {
            report(operation, error);
            if (error.name === 'AbortError') return;
            const retryLabel = t('Retry Download');
            void vscode.window.showWarningMessage(message, retryLabel).then(choice => {
                if (choice === retryLabel) void retry();
            });
        };
    }

    function startTraditional() {
        if (traditional) return Promise.resolve(traditional);
        if (traditionalPending) return traditionalPending;
        traditionalAttempted = true;
        traditionalPending = readTraditional(storage).catch(error => {
            if (error.code !== 'ENOENT') throw error;
            return withDownload(
                t('Japanese Word Hint is downloading Traditional Chinese definitions (about 31 MB).'),
                installTraditional
            );
        }).then(glosses => { traditional = glosses; return glosses; })
            .catch(handleDownloadFailure(
                t('Traditional Chinese dictionary setup failed'),
                t('Japanese Word Hint could not prepare Traditional Chinese definitions. Check your connection to GitHub and retry.'),
                startTraditional
            )).finally(() => { traditionalPending = undefined; });
        return traditionalPending;
    }

    function maybeStartTraditional(uri) {
        if (traditionalAttempted) return;
        const config = settings(uri);
        if (config.enabled && config.meanings.includes('zh-tw')) void startTraditional();
    }

    function startDictionary() {
        if (resources) return Promise.resolve(resources);
        if (pending) return pending;
        attempted = true;
        pending = prepareDictionary().then(({ directory, examples }) => {
            resources = { dictionary: new Dictionary(path.join(directory, 'runtime')), examples };
            return resources;
        }).catch(handleDownloadFailure(
            t('Dictionary setup failed'),
            t('Japanese Word Hint could not prepare the offline dictionary. Check your connection to GitHub and retry.'),
            startDictionary
        )).finally(() => { pending = undefined; });
        return pending;
    }

    if (settings(vscode.window.activeTextEditor?.document.uri).enabled) void startDictionary();
    maybeStartTraditional(vscode.window.activeTextEditor?.document.uri);
    context.subscriptions.push({ dispose: () => {
        for (const download of activeDownloads) download.abort();
    } });

    const syncMenu = () => {
        const editor = vscode.window.activeTextEditor;
        const config = settings(editor?.document.uri);
        return vscode.commands.executeCommand('setContext', SECTION + '.activeLanguage',
            Boolean(editor && config.enabled && config.languages.includes(editor.document.languageId)));
    };
    const updateActive = () => {
        maybeStartTraditional(vscode.window.activeTextEditor?.document.uri);
        void syncMenu().then(undefined, error => report(t('Could not update the editor menu'), error));
    };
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
        if (!word || /[\r\n]/u.test(word)) return vscode.window.showInformationMessage(t('Place the cursor on a word first.'));
        const global = vscode.workspace.getConfiguration(SECTION);
        const stored = global.inspect(key)?.globalValue;
        const values = Array.isArray(stored) ? stored : [];
        if (!values.some(item => typeof item === 'string' && lookupKey(item) === lookupKey(word))) {
            await global.update(key, [...values, word], vscode.ConfigurationTarget.Global);
        }
        return vscode.window.showInformationMessage(key === 'userWords' ? t('Added {0}', word) : t('Ignored {0}', word));
    }

    async function showFull() {
        const editor = vscode.window.activeTextEditor;
        if (!editor) return;
        const { document, selection } = editor;
        const config = settings(document.uri);
        const [data] = await Promise.all([
            startDictionary(),
            config.meanings.includes('zh-tw') ? startTraditional() : undefined,
        ]);
        if (!data) return;
        const hit = await findNear(document, selection.active, config, data.dictionary);
        if (!hit) return vscode.window.showInformationMessage(t('No dictionary entry found near the cursor.'));
        const markdown = new vscode.MarkdownString();
        hit.entries.forEach((entry, index) => {
            if (index) markdown.appendMarkdown('\n\n---\n\n');
            writeEntry(markdown, entry, data.examples, traditional, config, true);
        });
        const page = await vscode.workspace.openTextDocument({ language: 'markdown', content: markdown.value });
        await vscode.window.showTextDocument(page, { preview: true });
    }

    context.subscriptions.push(
        vscode.window.onDidChangeActiveTextEditor(updateActive),
        vscode.workspace.onDidChangeConfiguration(event => {
            if (event.affectsConfiguration(SECTION)) updateActive();
            if (event.affectsConfiguration(SECTION + '.enabled') && !attempted &&
                settings(vscode.window.activeTextEditor?.document.uri).enabled) void startDictionary();
        }),
        vscode.languages.registerCompletionItemProvider(completionSelector, {
            async provideCompletionItems(document, position, token) {
                try {
                    return resources ? await completions(document, position, token, resources, traditional) : [];
                } catch (error) {
                    report(t('Completion failed'), error);
                    return [];
                }
            }
        }),
        vscode.languages.registerHoverProvider('*', {
            async provideHover(document, position, token) {
                try {
                    const config = settings(document.uri);
                    if (!config.enabled || !config.hoverEnabled || !config.languages.includes(document.languageId)) return undefined;
                    if (!resources) return undefined;
                    const hit = await findNear(document, position, config, resources.dictionary, token);
                    if (!hit) return undefined;
                    const markdown = new vscode.MarkdownString();
                    hit.entries.slice(0, 3).forEach((entry, index) => {
                        if (index) markdown.appendMarkdown('\n\n---\n\n');
                        writeEntry(markdown, entry, resources.examples, traditional, config);
                    });
                    if (hit.entries.length > 3) {
                        markdown.appendMarkdown('\n\n');
                        markdown.appendText(t('More homographs or homophones are available. Open the full entry from the context menu.'));
                    }
                    return new vscode.Hover(markdown, new vscode.Range(position.line, hit.target.start, position.line, hit.target.end));
                } catch (error) {
                    report(t('Hover lookup failed'), error);
                    return undefined;
                }
            }
        }),
        vscode.commands.registerCommand(SECTION + '.addUserWord', () => updateWords('userWords')),
        vscode.commands.registerCommand(SECTION + '.ignoreWord', () => updateWords('ignoredWords')),
        vscode.commands.registerCommand(SECTION + '.showFullEntry', showFull),
        vscode.commands.registerCommand(SECTION + '.downloadDictionary', async () => {
            const wantsTraditional = settings(vscode.window.activeTextEditor?.document.uri).meanings.includes('zh-tw');
            const [data, extra] = await Promise.all([startDictionary(), wantsTraditional ? startTraditional() : undefined]);
            if (data && (!wantsTraditional || extra)) {
                vscode.window.showInformationMessage(t('Japanese Word Hint offline dictionary is ready.'));
            }
        })
    );
}

module.exports = { activate };
