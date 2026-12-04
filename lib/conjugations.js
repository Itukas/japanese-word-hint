'use strict';

const GODAN = {
    う: ['わ', 'い', 'え', 'お', 'って', 'った'],
    く: ['か', 'き', 'け', 'こ', 'いて', 'いた'],
    ぐ: ['が', 'ぎ', 'げ', 'ご', 'いで', 'いだ'],
    す: ['さ', 'し', 'せ', 'そ', 'して', 'した'],
    つ: ['た', 'ち', 'て', 'と', 'って', 'った'],
    ぬ: ['な', 'に', 'ね', 'の', 'んで', 'んだ'],
    ぶ: ['ば', 'び', 'べ', 'ぼ', 'んで', 'んだ'],
    む: ['ま', 'み', 'め', 'も', 'んで', 'んだ'],
    る: ['ら', 'り', 'れ', 'ろ', 'って', 'った'],
};

const LABELS = {
    dictionary: '辞書形',
    polite: 'ます形',
    politeAdjective: 'です形',
    attributive: 'な形',
    predicative: 'だ形',
    negative: 'ない形',
    negativePast: 'なかった形',
    te: 'て形',
    de: 'で形',
    past: 'た形',
    adjectivePast: '過去形',
    conditional: 'ば形',
    nara: 'なら形',
    potential: '可能形',
    passive: '受身形',
    causative: '使役形',
    causativePassive: '使役受身形',
    volitional: '意向形',
    imperative: '命令形',
};

function godan(word, pos) {
    const endings = GODAN[word.at(-1)];
    if (!endings) return {};

    const stem = word.slice(0, -1);
    const [a, i, e, o, te, past] = endings;
    const iku = pos.includes('Godan verb - Iku/Yuku special class');
    const uSpecial = pos.includes("Godan verb with 'u' ending (special class)");
    const honorific = pos.includes('Godan verb - -aru special class');
    const aru = pos.includes("Godan verb with 'ru' ending (irregular verb)");
    let negative = stem + a + 'ない';
    if (aru) negative = word.replace(/(?:ある|有る|在る)$/u, '') + 'ない';

    return {
        polite: stem + (honorific ? 'い' : i) + 'ます',
        negative,
        te: stem + (iku ? 'って' : uSpecial ? 'うて' : te),
        past: stem + (iku ? 'った' : uSpecial ? 'うた' : past),
        conditional: stem + e + 'ば',
        potential: honorific || aru ? undefined : stem + e + 'る',
        passive: honorific || aru ? undefined : stem + a + 'れる',
        causative: honorific || aru ? undefined : stem + a + 'せる',
        volitional: stem + o + 'う',
        imperative: stem + (honorific ? 'い' : e),
    };
}

function ichidan(word, kureru) {
    const stem = word.slice(0, -1);
    return {
        polite: stem + 'ます',
        negative: stem + 'ない',
        te: stem + 'て',
        past: stem + 'た',
        conditional: stem + 'れば',
        potential: stem + 'られる',
        passive: stem + 'られる',
        causative: stem + 'させる',
        volitional: stem + 'よう',
        imperative: kureru ? stem : stem + 'ろ',
    };
}

function suru(prefix) {
    return {
        polite: prefix + 'します',
        negative: prefix + 'しない',
        te: prefix + 'して',
        past: prefix + 'した',
        conditional: prefix + 'すれば',
        potential: prefix + 'できる',
        passive: prefix + 'される',
        causative: prefix + 'させる',
        volitional: prefix + 'しよう',
        imperative: prefix + 'しろ',
    };
}

function kuru(word) {
    const prefix = word.slice(0, -2);
    const orthography = word.at(-2);
    const [ki, ko, ku] = orthography === 'く' ? ['き', 'こ', 'く'] : Array(3).fill(orthography);
    const rareru = prefix + ko + 'られる';
    return {
        polite: prefix + ki + 'ます',
        negative: prefix + ko + 'ない',
        te: prefix + ki + 'て',
        past: prefix + ki + 'た',
        conditional: prefix + ku + 'れば',
        potential: rareru,
        passive: rareru,
        causative: prefix + ko + 'させる',
        volitional: prefix + ko + 'よう',
        imperative: prefix + ko + 'い',
    };
}

function adjective(word) {
    const stem = word.endsWith('いい') ? word.slice(0, -2) + 'よ' : word.slice(0, -1);
    return {
        politeAdjective: word + 'です',
        negative: stem + 'くない',
        te: stem + 'くて',
        adjectivePast: stem + 'かった',
        conditional: stem + 'ければ',
    };
}

function naAdjective(word) {
    return {
        attributive: word + 'な',
        predicative: word + 'だ',
        politeAdjective: word + 'です',
        negative: word + 'ではない',
        de: word + 'で',
        adjectivePast: word + 'だった',
        nara: word + 'なら',
    };
}

function conjugations({ word, pos }) {
    if (!pos?.length) return [];
    let dictionary = word;
    let forms;
    if (pos.includes('Kuru verb - special class') && /[来來く]る$/u.test(word)) {
        forms = kuru(word);
    } else if (pos.includes('suru verb - included')) {
        const base = word === '為る' ? 'する' : word;
        if (!base.endsWith('する')) return [];
        dictionary = base;
        forms = suru(base.slice(0, -2));
    } else if (pos.some(tag => tag.startsWith('Godan verb')) && !pos.includes('Godan verb - Uru old class verb (old form of Eru)')) {
        forms = godan(word, pos);
    } else if (word.endsWith('る') && (pos.includes('Ichidan verb') || pos.includes('Ichidan verb - kureru special class'))) {
        forms = ichidan(word, pos.includes('Ichidan verb - kureru special class'));
    } else if (pos.includes('noun or participle which takes the aux. verb suru')) {
        dictionary = word + 'する';
        forms = suru(word);
    } else if (word.endsWith('い') && (pos.includes('adjective (keiyoushi)') || pos.includes('adjective (keiyoushi) - yoi/ii class'))) {
        forms = adjective(word);
    } else if (pos.includes('adjectival nouns or quasi-adjectives (keiyodoshi)')) {
        forms = naAdjective(word);
    } else {
        return [];
    }

    const values = {
        dictionary,
        ...forms,
        negativePast: forms.negative && forms.negative.slice(0, -1) + 'かった',
        causativePassive: forms.causative && forms.causative.slice(0, -1) + 'られる',
    };
    return Object.entries(LABELS).flatMap(([key, label]) => values[key] ? [[label, values[key]]] : []);
}

module.exports = { conjugations };
