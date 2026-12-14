'use strict';

const { englishPhoneticLabel, writeEnglishDetails } = require('./lib/english-format');

const path = require('node:path');
const { stat } = require('node:fs/promises');
const vscode = require('vscode');
const { completionPolicy } = require('./lib/completion-policy');
const { shouldSuppress } = require('./lib/context');
const { Dictionary, lookupKey, ROMAJI } = require('./lib/dictionary');
const { completionPrefixes, lookupTargets, englishTarget } = require('./lib/input');
const { EnglishDictionary, englishKey } = require('./lib/english-dictionary');
const { KoreanDictionary, KOREAN_LANGUAGES, koreanKey } = require('./lib/korean-dictionary');
const { koreanTarget, koreanPronunciationLabel, writeKoreanDetails } = require('./lib/korean-editor');
const { conjugations } = require('./lib/conjugations');
const { cacheDirectory, readInstalled, installDictionary } = require('./lib/dictionary-install');
const { japanesePos } = require('./lib/part-of-speech');

const SECTION = 'japaneseWordHint';
const ENGLISH_MANIFEST = 'https://github.com/Itukas/japanese-word-hint/releases/download/english-dictionary-v2026-12-04/manifest.json';
const ENGLISH_MANIFEST_SHA256 = '73474b7677026ce603e4bce4d64a4aaa17d4d2a65b71746c56ef5f60441d25e1';
const KOREAN_MANIFEST = 'https://github.com/Itukas/japanese-word-hint/releases/download/korean-dictionary-v1/manifest.json';
const KOREAN_MANIFEST_SHA256 = 'd0b0d47178138bc470cb53eb85f41ab3a8d4d1e824ede72cf7b0761f2bc5c7b5';
const LANGUAGES = ['markdown', 'latex', 'plaintext'];
const MEANING_LABELS = { jp: 'JP', zh: 'CN', en: 'EN' };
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
    const meanings = Array.isArray(selected) ? [...new Set(selected)].filter(key => Object.hasOwn(MEANING_LABELS, key)) : DEFAULT_MEANINGS;
    const koreanMeanings = config.get('koreanMeaningLanguages', KOREAN_LANGUAGES);
    return {
        enabled: config.get('enabled', true),
        completionEnabled: config.get('completionEnabled', true),
        hoverEnabled: config.get('hoverEnabled', true),
        romajiEnabled: config.get('romajiEnabled', true),
        englishEnabled: config.get('englishEnabled', false),
        englishMaxResults: bounded('englishMaxResults', 20, 1000),
        englishShowPhonetics: config.get('englishShowPhonetics', true),
        koreanEnabled: config.get('koreanEnabled', false),
        koreanMaxResults: bounded('koreanMaxResults', 20, 1000),
        koreanRomajiEnabled: config.get('koreanRomajiEnabled', false),
        koreanShowConjugations: config.get('koreanShowConjugations', true),
        koreanMeanings: Array.isArray(koreanMeanings)
            ? [...new Set(koreanMeanings)].filter(language => KOREAN_LANGUAGES.includes(language))
            : KOREAN_LANGUAGES,
        showConjugations: config.get('showConjugations', false),
        languages: Array.isArray(languages) ? languages : LANGUAGES,
        meanings: meanings.length || selected.length === 0 ? meanings : DEFAULT_MEANINGS,
        completionMeaningLimit: meaningLimit('completionMeaningLimit', 1),
        hoverMeaningLimit: meaningLimit('hoverMeaningLimit', 6),
        minPrefixLength: bounded('minPrefixLength', 2, 10),
        maxResults: bounded('maxResults', 20, 1000),
        userWords: [...new Set(words('userWords'))],
        ignoredWords: new Set(words('ignoredWords').map(lookupKey))
    };
}

function excluded(document, position, lineText, allowQuotes = false) {
    return shouldSuppress({
        lineText, allowQuotes, character: position.character, languageId: document.languageId,
        lineIndex: position.line, lineAt: index => document.lineAt(index).text
    });
}

function shortened(text, limit) {
    return text.length > limit ? text.slice(0, limit).trimEnd() + '…' : text;
}

function readingAndPos(entry) {
    const accents = entry.id ? require('./dictionary/pitch-accents.json')[entry.id] : undefined;
    const notation = accents?.map(value => value === 0 ? '⓪'
        : value <= 20 ? String.fromCodePoint(0x245f + value) : '[' + value + ']').join('');
    const kana = notation ? entry.reading + notation : entry.reading === entry.word ? undefined : entry.reading;
    const reading = [kana, entry.romaji].filter(Boolean).join(' / ');
    return [reading, entry.pos?.map(japanesePos).join('・')].filter(Boolean).join(' · ');
}

function writeMeaningsAndExample(markdown, entry, examples, languages, limit, chars) {
    const example = entry.id && languages.length ? examples[entry.id] : undefined;
    if (example) {
        if (markdown.value) markdown.appendMarkdown('\n\n');
        markdown.appendMarkdown('**例文**　');
        markdown.appendText(example.text);
    }

    let separateFromHeading = true;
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
        markdown.appendMarkdown('**' + label + '**：');
        markdown.appendText(form);
    }
}

function writeEntry(markdown, entry, examples, config, full = false) {
    markdown.appendMarkdown('**');
    if (entry.inflectedFrom) {
        markdown.appendText(entry.inflectedFrom);
        markdown.appendMarkdown('** → **');
    }
    markdown.appendText(entry.word);
    markdown.appendMarkdown('**');
    if (entry.korean) {
        writeKoreanDetails(markdown, entry, config, full ? Infinity : config.hoverMeaningLimit, true, t);
        return;
    }
    if (entry.english) {
        writeEnglishDetails(markdown, entry, full ? Infinity : config.hoverMeaningLimit);
        return;
    }
    const detail = readingAndPos(entry);
    if (detail) {
        markdown.appendMarkdown('  \n');
        markdown.appendText(detail);
    }
    if (entry.userWord) {
        markdown.appendMarkdown('\n\n');
        markdown.appendText(t('Personal dictionary'));
    }
    writeMeaningsAndExample(markdown, entry, examples, config.meanings, full ? Infinity : config.hoverMeaningLimit, full ? Infinity : 600);
    writeConjugations(markdown, entry, config);
}

const completionDetails = new WeakMap();

function userEntry(word) {
    return { word, userWord: true };
}

async function completions(document, position, token, { dictionary, examples }, config) {
    const line = document.lineAt(position).text;
    for (const prefix of completionPrefixes(line, position.character, config)) {
        if (token.isCancellationRequested) return [];
        const key = lookupKey(prefix);
        const userMatches = config.userWords
            .filter(word => lookupKey(word).startsWith(key) && !config.ignoredWords.has(lookupKey(word)))
            .map(word => ({ entry: userEntry(word), match: word }));
        const userKeys = new Set(userMatches.map(({ entry }) => lookupKey(entry.word)));
        const accept = config.ignoredWords.size || userKeys.size ? entry => {
            const word = lookupKey(entry.word);
            return !config.ignoredWords.has(word) && !userKeys.has(word);
        } : undefined;
        const matches = config.ignoredWords.has(key) || userMatches.length > config.maxResults ? []
            : await dictionary.search(prefix, false, {
                limit: config.maxResults + 1 - userMatches.length,
                compact: true,
                cancelled: token,
                accept
            });
        if (token.isCancellationRequested) return [];
        const entries = [...userMatches, ...matches];
        if (!entries.length) continue;

        const range = new vscode.Range(position.translate(0, -prefix.length), position);
        const items = entries.slice(0, config.maxResults).map(({ entry, match, resolve = () => entry }, index) => {
            const label = { label: entry.word, description: entry.reading === entry.word ? undefined : entry.reading };
            const item = new vscode.CompletionItem(label, vscode.CompletionItemKind.Text);
            completionDetails.set(item, async documentation => {
                const full = await resolve();
                if (full.userWord) documentation.appendText(t('Personal dictionary'));
                writeMeaningsAndExample(documentation, full, examples, config.meanings, config.completionMeaningLimit, 400);
                writeConjugations(documentation, full, config);
            });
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

async function englishCompletions(document, position, config, token, search) {
    const line = document.lineAt(position).text;
    if (!config.englishEnabled) return [];
    const target = englishTarget(line, position.character, true);
    if (!target || [...target.text].length < config.minPrefixLength || config.ignoredWords.has(lookupKey(target.text))) return [];
    const entries = await search(target.text, false, token, {
        limit: config.englishMaxResults, compact: true, cancelled: token,
        accept: config.ignoredWords.size ? entry => !config.ignoredWords.has(lookupKey(entry.word)) : undefined
    });
    const range = new vscode.Range(position.translate(0, -target.text.length), position);
    const key = englishKey(target.text);
    return entries.map(({ entry, resolve }, index) => {
        const item = new vscode.CompletionItem({
            label: entry.word,
            description: config.englishShowPhonetics ? englishPhoneticLabel(entry) : undefined
        }, vscode.CompletionItemKind.Text);
        completionDetails.set(item, async documentation => writeEnglishDetails(documentation, await resolve(), config.completionMeaningLimit));
        item.filterText = target.text + englishKey(entry.word).slice(key.length);
        item.insertText = entry.word;
        item.range = range;
        item.sortText = '~' + String(index).padStart(4, '0');
        return item;
    });
}

async function koreanLookup(document, position, config, token, search, completion) {
    const line = document.lineAt(position).text;
    if (!config.koreanEnabled || (!completion && excluded(document, position, line))) return undefined;
    const target = koreanTarget(line, position.character, completion, config.koreanRomajiEnabled);
    if (!target || config.ignoredWords.has(lookupKey(target.text))) return undefined;
    const accept = entry => !config.ignoredWords.has(lookupKey(entry.word));
    const seen = new Set();
    const matches = await search(target, !completion, token, completion ? config.koreanMaxResults : Infinity,
        completion ? {
            limit: config.koreanMaxResults, compact: true, cancelled: token,
            accept: target.roman ? accept : entry => {
                if (!accept(entry) || seen.has(entry.word)) return false;
                seen.add(entry.word);
                return true;
            }
        } : { cancelled: token });
    const entries = completion ? matches : matches.filter(({ entry }) => accept(entry));
    return entries.length ? { target, entries } : undefined;
}

async function koreanCompletions(document, position, config, token, search) {
    const hit = await koreanLookup(document, position, config, token, search, true);
    if (!hit) return [];
    const { target } = hit;
    const range = new vscode.Range(position.line, target.start, position.line, target.end);
    const items = [];
    const seen = new Set();
    const key = koreanKey(target.text);
    for (const { entry, match, resolve } of hit.entries) {
        if (seen.has(entry.word)) continue;
        seen.add(entry.word);
        const item = new vscode.CompletionItem({
            label: entry.word,
            description: koreanPronunciationLabel(entry.korean.pronunciation)
        }, vscode.CompletionItemKind.Text);
        completionDetails.set(item, async documentation =>
            writeKoreanDetails(documentation, await resolve(), config, config.completionMeaningLimit, false, t));
        item.detail = entry.korean.pos;
        item.filterText = target.text + koreanKey(match).slice(key.length);
        item.insertText = entry.word;
        item.range = range;
        item.sortText = '~~' + String(items.length).padStart(4, '0');
        items.push(item);
        if (items.length >= config.koreanMaxResults) break;
    }
    return items;
}

async function findKoreanNear(document, position, config, token, search) {
    const hit = await koreanLookup(document, position, config, token, search, false);
    return hit && { target: hit.target, entries: hit.entries.map(({ entry }) => entry) };
}

async function findNear(document, position, config, dictionary, token) {
    const line = document.lineAt(position).text;
    if (excluded(document, position, line)) return undefined;
    for (const target of lookupTargets(line, position.character, config.romajiEnabled)) {
        if (token?.isCancellationRequested) return undefined;
        const key = lookupKey(target.text);
        if (config.ignoredWords.has(key)) continue;
        const matches = await dictionary.search(target.text, true, { cancelled: token });
        if (token?.isCancellationRequested) return undefined;
        const entries = matches.map(({ entry }) => entry).filter(entry => !config.ignoredWords.has(lookupKey(entry.word)));
        const custom = config.userWords.find(word => lookupKey(word) === key);
        if (!entries.length && custom) entries.push(userEntry(custom));
        if (entries.length) return { entries, target };
    }
    return undefined;
}

async function findEnglishNear(document, position, config, token, search) {
    const line = document.lineAt(position).text;
    if (!config.englishEnabled || excluded(document, position, line)) return undefined;
    const target = englishTarget(line, position.character);
    if (!target || config.ignoredWords.has(lookupKey(target.text))) return undefined;
    const matches = await search(target.text, true, token);
    const entries = matches.map(({ entry }) => entry).filter(entry => !config.ignoredWords.has(lookupKey(entry.word)));
    return entries.length ? { entries, target } : undefined;
}

function combinedHit(japanese, english) {
    if (!japanese || !english) return japanese ?? english;
    if (japanese.target.start !== english.target.start || japanese.target.end !== english.target.end) return japanese;
    return { target: japanese.target, entries: [...english.entries, ...japanese.entries] };
}

let shutdown;

async function activate(context) {
    // Match language-specific providers at the same priority, so their suggestions
    // do not prevent this provider from running. Settings still gate each request.
    const completionSelector = [...await vscode.languages.getLanguages(), '*'];
    const output = vscode.window.createOutputChannel('Japanese Word Hint');
    context.subscriptions.push(output);
    const report = (operation, error) => output.appendLine(operation + '\n' + (error.stack || String(error)));
    let resources;
    let pending;
    let japaneseCancelled = false;
    const activeDownloads = new Set();
    const bundledDirectory = path.join(__dirname, 'dictionary');
    const storage = context.globalStorageUri.fsPath;
    let english;
    let korean;

    function clearEnglish() {
        english?.abort.abort();
        const disposal = english?.dictionary.dispose();
        english = undefined;
        return disposal;
    }

    function clearKorean() {
        korean?.abort.abort();
        const disposal = korean?.dictionary.dispose();
        korean = undefined;
        return disposal;
    }

    function downloadOptional(title, operation, lifetime) {
        // Cancellation detaches this dictionary instance until the user re-enables it.
        return vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title,
            cancellable: true
        }, async (progress, token) => {
            const cancellation = token.onCancellationRequested(() => lifetime.abort());
            if (token.isCancellationRequested) lifetime.abort();
            try {
                lifetime.signal.throwIfAborted();
                return await operation(lifetime.signal, update => progress.report(update));
            } finally {
                cancellation.dispose();
            }
        });
    }

    async function searchEnglish(value, exact, token, options) {
        if (token?.isCancellationRequested) return [];
        try {
            if (!english) {
                const abort = new AbortController();
                const dictionary = new EnglishDictionary({
                    source: ENGLISH_MANIFEST,
                    manifestHash: ENGLISH_MANIFEST_SHA256,
                    storage,
                    diskBacked: true,
                    signal: abort.signal,
                    withProgress: operation => downloadOptional(
                        t('Japanese Word Hint is downloading English dictionary data.'), operation, abort
                    )
                });
                english = { abort, dictionary };
            }
            const { abort, dictionary } = english;
            if (abort.signal.aborted) return [];
            const matches = exact ? await dictionary.searchHover(value, token) : await dictionary.search(value, false, options);
            return abort.signal.aborted || token?.isCancellationRequested ? [] : matches;
        } catch (error) {
            if (error.name !== 'AbortError') report(t('English dictionary lookup failed'), error);
            return [];
        }
    }

    async function searchKorean(target, exact, token, limit, options) {
        if (token?.isCancellationRequested) return [];
        try {
            if (!korean) {
                const abort = new AbortController();
                const dictionary = new KoreanDictionary({
                    source: process.env.JAPANESE_WORD_HINT_KOREAN_SOURCE || KOREAN_MANIFEST,
                    manifestHash: KOREAN_MANIFEST_SHA256,
                    storage,
                    diskBacked: true,
                    signal: abort.signal,
                    withProgress: operation => downloadOptional(
                        t('Japanese Word Hint is downloading Korean dictionary data.'), operation, abort
                    )
                });
                korean = { abort, dictionary };
            }
            const { abort, dictionary } = korean;
            if (abort.signal.aborted) return [];
            const matches = await dictionary.search(target.text, exact, target.roman, limit, options);
            return abort.signal.aborted || token?.isCancellationRequested ? [] : matches;
        } catch (error) {
            if (error.name !== 'AbortError') report(t('Korean dictionary lookup failed'), error);
            return [];
        }
    }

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

    function startDictionary() {
        if (resources) return Promise.resolve(resources);
        if (pending) return pending;
        if (japaneseCancelled) return Promise.resolve(undefined);
        pending = prepareDictionary().then(({ directory, examples }) => {
            resources = { dictionary: new Dictionary(path.join(directory, 'runtime'), { diskBacked: true }), examples };
            return resources;
        }).catch(error => {
            if (error.name === 'AbortError') japaneseCancelled = true;
            handleDownloadFailure(
                t('Dictionary setup failed'),
                t('Japanese Word Hint could not prepare the offline dictionary. Check your connection to GitHub and retry.'),
                startDictionary
            )(error);
        }).finally(() => { pending = undefined; });
        return pending;
    }

    async function japaneseResources(document, position, config, token, completion) {
        if (token?.isCancellationRequested) return undefined;
        const line = document.lineAt(position).text;
        if (!completion && excluded(document, position, line)) return undefined;
        const targets = completion ? completionPrefixes(line, position.character, config)
            : lookupTargets(line, position.character, config.romajiEnabled);
        if (!targets.length) return undefined;
        const data = await startDictionary();
        return token?.isCancellationRequested ? undefined : data;
    }

    shutdown = async () => {
        for (const download of activeDownloads) download.abort();
        await Promise.all([clearEnglish(), clearKorean(), pending]);
        await resources?.dictionary.dispose();
    };

    const syncMenu = () => {
        const editor = vscode.window.activeTextEditor;
        const config = settings(editor?.document.uri);
        return vscode.commands.executeCommand('setContext', SECTION + '.activeLanguage',
            Boolean(editor && config.enabled && config.languages.includes(editor.document.languageId)));
    };
    const updateActive = () => {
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
        const target = targets.at(-1) ?? (config.koreanEnabled ? koreanTarget(line, position.character, false, false) : undefined)
            ?? (config.englishEnabled ? englishTarget(line, position.character) : undefined);
        const word = editor.selection.isEmpty
            ? target?.text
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
        if (!config.enabled) return;
        const [englishHit, koreanHit] = await Promise.all([
            findEnglishNear(document, selection.active, config, undefined, searchEnglish),
            findKoreanNear(document, selection.active, config, undefined, searchKorean)
        ]);
        const data = await japaneseResources(document, selection.active, config, undefined, false);
        const otherHit = combinedHit(data && await findNear(document, selection.active, config, data.dictionary), englishHit);
        const hit = koreanHit?.target.roman ? combinedHit(otherHit, koreanHit) : combinedHit(koreanHit, otherHit);
        if (!hit) return vscode.window.showInformationMessage(t('No dictionary entry found near the cursor.'));
        const markdown = new vscode.MarkdownString();
        hit.entries.forEach((entry, index) => {
            if (index) markdown.appendMarkdown('\n\n---\n\n');
            writeEntry(markdown, entry, data?.examples, config, true);
        });
        const page = await vscode.workspace.openTextDocument({ language: 'markdown', content: markdown.value });
        await vscode.window.showTextDocument(page, { preview: true });
    }

    async function provideSuggestions(document, position, token, context, manual = false) {
        try {
            const config = settings(document.uri);
            if (!config.enabled || !config.completionEnabled || !config.languages.includes(document.languageId)) return [];
            const mode = vscode.workspace.getConfiguration(SECTION, document).get('completionPriority', 'auto');
            const policy = completionPolicy(mode, document, position, manual);
            if (!policy || excluded(document, position, document.lineAt(position).text, policy.allowQuotes)) return [];
            const [japanese, englishItems, koreanItems] = await Promise.all([
                japaneseResources(document, position, config, token, true)
                    .then(data => data ? completions(document, position, token, data, config) : [])
                    .catch(error => {
                        report(t('Completion failed'), error);
                        return [];
                    }),
                englishCompletions(document, position, config, token, searchEnglish),
                koreanCompletions(document, position, config, token, searchKorean)
            ]);
            if (token.isCancellationRequested) return [];
            if (policy.lower) {
                const groups = [japanese.items ?? japanese, englishItems, koreanItems];
                groups.forEach((items, group) => {
                    for (const item of items) item.sortText = '~~~' + group + '_' + item.sortText.slice(-4);
                });
            }
            if (!englishItems.length && !koreanItems.length) return japanese;
            return new vscode.CompletionList([...(japanese.items ?? japanese), ...englishItems, ...koreanItems], true);
        } catch (error) {
            report(t('Completion failed'), error);
            return [];
        }
    }

    async function suggestDictionary() {
        const editor = vscode.window.activeTextEditor;
        if (!editor) return;
        const { document, selection } = editor;
        const version = document.version;
        const cancellation = new vscode.CancellationTokenSource();
        const changed = vscode.workspace.onDidChangeTextDocument(event => {
            if (event.document === document) cancellation.cancel();
        });
        try {
            const result = await provideSuggestions(document, selection.active, cancellation.token, undefined, true);
            if (cancellation.token.isCancellationRequested || vscode.window.activeTextEditor !== editor) return;
            const choices = (result.items ?? result).map(item => ({ ...item.label, detail: item.detail, item }));
            if (!choices.length) return vscode.window.showInformationMessage(t('No dictionary entry found near the cursor.'));
            const choice = await vscode.window.showQuickPick(choices, { matchOnDescription: true }, cancellation.token);
            if (choice && editor === vscode.window.activeTextEditor && document.version === version) {
                await editor.edit(edit => edit.replace(choice.item.range, choice.item.insertText));
            }
        } finally {
            changed.dispose();
            cancellation.dispose();
        }
    }

    context.subscriptions.push(
        vscode.window.onDidChangeActiveTextEditor(updateActive),
        vscode.workspace.onDidChangeConfiguration(event => {
            if (event.affectsConfiguration(SECTION)) updateActive();
            if (event.affectsConfiguration(SECTION + '.enabled')) japaneseCancelled = false;
            if (['englishEnabled', 'enabled']
                .some(key => event.affectsConfiguration(SECTION + '.' + key))) {
                clearEnglish();
            }
            if (['koreanEnabled', 'enabled'].some(key => event.affectsConfiguration(SECTION + '.' + key))) {
                clearKorean();
            }
        }),
        vscode.languages.registerCompletionItemProvider(completionSelector, {
            async resolveCompletionItem(item, token) {
                const write = completionDetails.get(item);
                if (!write || token.isCancellationRequested) return item;
                const documentation = new vscode.MarkdownString();
                try {
                    await write(documentation);
                } catch (error) {
                    report(t('Completion failed'), error);
                }
                if (token.isCancellationRequested) return item;
                if (documentation.value) item.documentation = documentation;
                completionDetails.delete(item);
                return item;
            },
            provideCompletionItems: provideSuggestions
        }),
        vscode.languages.registerHoverProvider('*', {
            async provideHover(document, position, token) {
                try {
                    const config = settings(document.uri);
                    if (!config.enabled || !config.hoverEnabled || !config.languages.includes(document.languageId)) return undefined;
                    const [japanese, englishHit, koreanHit] = await Promise.all([
                        japaneseResources(document, position, config, token, false)
                            .then(data => data && findNear(document, position, config, data.dictionary, token))
                            .catch(error => {
                                report(t('Hover lookup failed'), error);
                            }),
                        findEnglishNear(document, position, config, token, searchEnglish),
                        findKoreanNear(document, position, config, token, searchKorean)
                    ]);
                    if (token.isCancellationRequested) return undefined;
                    const otherHit = combinedHit(japanese, englishHit);
                    const hit = koreanHit?.target.roman ? combinedHit(otherHit, koreanHit) : combinedHit(koreanHit, otherHit);
                    if (!hit) return undefined;
                    const markdown = new vscode.MarkdownString();
                    hit.entries.slice(0, 3).forEach((entry, index) => {
                        if (index) markdown.appendMarkdown('\n\n---\n\n');
                        writeEntry(markdown, entry, resources?.examples, config);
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
        vscode.commands.registerCommand(SECTION + '.suggestDictionary', suggestDictionary),
        vscode.commands.registerCommand(SECTION + '.downloadDictionary', async () => {
            japaneseCancelled = false;
            if (await startDictionary()) {
                vscode.window.showInformationMessage(t('Japanese Word Hint offline dictionary is ready.'));
            }
        })
    );
}

module.exports = { activate, deactivate: () => shutdown?.() };
