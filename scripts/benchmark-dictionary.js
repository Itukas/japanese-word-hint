'use strict';

// node --expose-gc scripts/benchmark-dictionary.js <checkout> <copied-globalStorage> [core|provider]
// Set JWH_BASELINE=1 for the v0.1.19 checkout. Set TEMP/TMP to an empty
// directory to measure only this process's generated dictionary files.
const path = require('node:path');
const fs = require('node:fs');
const Module = require('node:module');
const { performance } = require('node:perf_hooks');
const { createHash } = require('node:crypto');
const [repo, storage, mode = 'core'] = process.argv.slice(2);
const runtime = path.join(storage, 'dictionary-4704bfe9b7cfa521', 'runtime');
const load = name => require(path.join(repo, 'lib', name));
const { Dictionary, lookupKey } = load('dictionary');
const { EnglishDictionary } = load('english-dictionary');
const { KoreanDictionary } = load('korean-dictionary');
const en = '73474b7677026ce603e4bce4d64a4aaa17d4d2a65b71746c56ef5f60441d25e1';
const ko = 'd0b0d47178138bc470cb53eb85f41ab3a8d4d1e824ede72cf7b0761f2bc5c7b5';
const options = (tag, manifestHash) => ({
    source: 'https://github.com/Itukas/japanese-word-hint/releases/download/' + tag + '/manifest.json',
    manifestHash, storage, signal: new AbortController().signal, diskBacked: !process.env.JWH_BASELINE,
    withProgress: () => { throw Error('Benchmark requires complete local dictionaries'); }
});
const datasets = [
    ['ja', ['あ','か','きょ','た','しん','み','学','日本','kan','shi','sy','tabe','ch','ko','s','k'],
        ['日本','学校','食べる','ありがとう','東京','銀行','shimbun','gakkou','観る','読む','橋','猫'], 'zzzzzzzz'],
    ['en', ['a','s','he','pre','con','re','th','di','un','wo','app','sta','b','de','tr','in'],
        ['hello','fork','record','run','apple','colour','house','time','well','write','read','London'], 'zzzzzzzz'],
    ['ko', ['가','사','공','한','한국','가ᄀ','학','나','ann','han','sa','g','b','s','ga','meo'],
        ['가다','사랑','공부','한국','한국어','안녕하세요','학교','말','사과','먹다','나무','눈'], 'zzzzzzzz']
];
class Position {
    constructor(line, character) { Object.assign(this, { line, character }); }
    translate(line, character) { return new Position(this.line + line, this.character + character); }
}
class MarkdownString {
    constructor() { this.value = ''; }
    appendMarkdown(value) { this.value += value; return this; }
    appendText(value) { return this.appendMarkdown(value); }
    appendCodeblock(value) { return this.appendMarkdown(value); }
}
const token = { isCancellationRequested: false, onCancellationRequested: () => ({ dispose() {} }) };
async function make() {
    const ja = new Dictionary(runtime, {diskBacked: !process.env.JWH_BASELINE});
    const english = new EnglishDictionary(options('english-dictionary-v2026-12-04', en));
    const korean = new KoreanDictionary(options('korean-dictionary-v1', ko));
    const api = {};
    if (mode === 'provider') {
        let language;
        const settings = { englishEnabled: false, koreanEnabled: false, koreanRomajiEnabled: true,
            romajiEnabled: true, languages: ['plaintext'], minPrefixLength: 1 };
        const idle = () => {};
        const vscode = {
            CompletionItem: class { constructor(label) { this.label = label; } },
            CompletionList: class { constructor(items, isIncomplete) { Object.assign(this, {items, isIncomplete}); } },
            Hover: class { constructor(contents) { this.contents = contents; } },
            Range: class {}, MarkdownString, CompletionItemKind: {Text: 0},
            l10n: {t: value => value},
            window: { createOutputChannel: () => ({appendLine: value => { throw Error(value); }}),
                withProgress: () => { throw Error('Unexpected download'); }, onDidChangeActiveTextEditor: idle,
                showInformationMessage: idle },
            workspace: {getConfiguration: () => ({ get: (key, fallback) => settings[key] ?? fallback }),
                onDidChangeConfiguration: idle },
            languages: {getLanguages: async () => ['plaintext'], registerCompletionItemProvider: (_, handler) => api.completion = handler,
                registerHoverProvider: (_, handler) => api.hover = handler },
            commands: {registerCommand: (_, fn) => { if (_.endsWith('.downloadDictionary')) api.prepare = fn; },
                executeCommand: async () => {}}
        };
        const original = Module._load;
        Module._load = function(name, ...args) { return name === 'vscode' ? vscode : original.call(this, name, ...args); };
        const subscriptions = [];
        try { await require(path.join(repo,'extension')).activate({globalStorageUri:{fsPath:storage}, subscriptions}); }
        finally { Module._load = original; }
        api.setLanguage = value => {
            if (language === value) return;
            language = value;
            settings.englishEnabled = value === 'en' || value === 'all';
            settings.koreanEnabled = value === 'ko' || value === 'all';
        };
        api.query = async (lang, value, exact) => {
            api.setLanguage(lang);
            const document = { uri: {scheme:'file',fsPath:'benchmark.txt'}, languageId:'plaintext', lineAt: () => ({text:value}) };
            const position = new Position(0, exact ? Math.floor(value.length / 2) : value.length);
            if (exact) return api.hover.provideHover(document, position, token);
            return api.completion.provideCompletionItems(document, position, token);
        };
    }
    return {ja,en:english,ko:korean,api};
}
async function query(engine, lang, value, exact) {
    if (mode === 'provider') return engine.api.query(lang, value, exact);
    return (() => {
        const opts = !exact && !process.env.JWH_BASELINE ? { limit:20, compact:true } : undefined;
        return lang === 'ko' ? engine.ko.search(value, exact, /^[a-z]+$/u.test(value), exact ? Infinity : 20, opts)
            : engine[lang].search(value, exact, opts);
    })();
}
function canonical(value) {
    if (Array.isArray(value)) return value.map(canonical);
    if (!value || typeof value !== 'object') return value;
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
}

function stats(values) {
    values.sort((a,b) => a-b);
    return [0.5, 0.95, 0.99].map(p => +values[Math.ceil(p*values.length)-1].toFixed(4));
}
function mem() {
    global.gc();
    const { rss, heapUsed, external } = process.memoryUsage();
    return [rss, heapUsed, external].map(v => +(v/1048576).toFixed(2));
}
async function main() {
    const initial = mem();
    const warm = {ja:['た','たべ','たべる'],en:['p','pre','pred','previ'],ko:['가','가다','가족','가게']};
    const start = performance.now();
    const engine = await make();
    const startupMs = performance.now() - start;
    const results = {};
    const checksum = createHash('sha256');
    let baselinePrepareMs;
    if (mode === 'provider' && process.env.JWH_BASELINE) {
        const before = performance.now();
        await engine.api.prepare();
        baselinePrepareMs = performance.now() - before;
    }
    for (const [lang, prefixes, exacts, miss] of datasets) {
        const cold = [];
        for (const [value, exact] of [[prefixes[1], false], [exacts[0], true], [prefixes[0], false], ...prefixes.slice(2,10).map(value => [value,false])]) {
            const before = performance.now();
            await query(engine, lang, value, exact);
            cold.push(+(performance.now()-before).toFixed(3));
        }
        const result = {coldFirstMs:cold[0],firstPassMs:stats(cold),firstPassSamples:cold};
        for (const [name, cases, exact] of [['prefix',prefixes,false], ['exact',exacts,true],
            ['hot',warm[lang],false], ['repeated',[prefixes[1]],false], ['miss',[miss],true]]) {
            const observations = [];
            for (const value of cases) {
                const result = await query(engine, lang, value, exact);
                if (mode === 'provider' && !exact) {
                    for (const item of result.items ?? result) await engine.api.completion.resolveCompletionItem?.(item, token);
                }
                const output = mode === 'core' && !exact ? await Promise.all(result.slice(0,20).map(async ({entry,match,resolve}) => ({ entry:await resolve?.() ?? entry, match }))) : result;
                checksum.update(JSON.stringify(canonical(output ?? null)));
            }
            const cpu = process.cpuUsage();
            const count = process.env.JWH_PARITY_ONLY ? 1
                : name === 'prefix' || name === 'exact' ? 8 : name === 'hot' ? 50 : 200;
            for (let i=0;i<count;i++) for (const value of cases) {
                const before = performance.now();
                await query(engine, lang, value, exact);
                observations.push(performance.now()-before);
            }
            const used = process.cpuUsage(cpu);
            result[name] = {ms:stats(observations),cpuMs:+((used.user+used.system)/1000).toFixed(2),n:observations.length};
        }
        results[lang] = result;
    }
    if (mode === 'provider' && !process.env.JWH_PARITY_ONLY) {
        const observe = async (cases, exact, count) => {
            const values = [];
            for (const value of cases) await query(engine, 'all', value, exact);
            const cpu = process.cpuUsage();
            for (let i = 0; i < count; i++) for (const value of cases) {
                const before = performance.now();
                await query(engine, 'all', value, exact);
                values.push(performance.now() - before);
            }
            const used = process.cpuUsage(cpu);
            return {ms:stats(values), n:values.length, cpuMs:+((used.user+used.system)/1000).toFixed(2)};
        };
        results.all = {
            prefix: await observe(datasets.flatMap(([,cases]) => cases.slice(2,10)), false, 4),
            exact: await observe(datasets.flatMap(([, ,cases]) => cases.slice(0,6)), true, 4)
        };
    }
    mem();
    const temp = require('node:os').tmpdir();
    const fileBytes = folder => fs.readdirSync(folder,{withFileTypes:true}).reduce((sum,entry) => {
        const file = path.join(folder,entry.name);
        return sum + (entry.isDirectory() ? fileBytes(file) : fs.statSync(file).size);
    },0);
    const generatedBytes = fs.readdirSync(temp).filter(name => name.startsWith('japanese-word-hint-'))
        .reduce((sum,name) => sum + fileBytes(path.join(temp,name)),0);
    console.log(JSON.stringify({mode,startupMs,baselinePrepareMs,initial,final:mem(),
        peakRssMiB: process.resourceUsage().maxRSS / 1024,sourceBytes:fileBytes(storage),generatedBytes,results,
        checksum:checksum.digest('hex')},null,2));
    if (mode === 'provider') await require(path.join(repo,'extension')).deactivate?.();
    await Promise.all([engine.ja,engine.en,engine.ko].map(value => value.dispose?.()));
}
main().catch(error => { console.error(error); process.exitCode = 1; });
