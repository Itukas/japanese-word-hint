'use strict';

const labels = new Map([
    ["'ku' adjective (archaic)", 'ク活用形容詞（文語）'],
    ["'shiku' adjective (archaic)", 'シク活用形容詞（文語）'],
    ["'taru' adjective", 'タリ活用形容動詞'],
    ['Godan verb - -aru special class', 'ラ行五段動詞（特殊活用）'],
    ['Godan verb - Iku/Yuku special class', 'カ行五段動詞（行く型）'],
    ["Godan verb with 'ru' ending (irregular verb)", 'ラ行五段動詞（不規則）'],
    ["Godan verb with 'u' ending (special class)", 'ワ行五段動詞（特殊活用）'],
    ['Ichidan verb', '一段動詞'],
    ['Ichidan verb - kureru special class', '一段動詞（くれる型）'],
    ['Ichidan verb - zuru verb (alternative form of -jiru verbs)', '一段動詞（ずる型）'],
    ['Kuru verb - special class', 'カ行変格活用動詞'],
    ["Nidan verb (lower class) with 'u' ending and 'we' conjugation (archaic)", 'ワ行下二段動詞（文語）'],
    ["Nidan verb with 'u' ending (archaic)", 'ア行下二段動詞（文語）'],
    ['adjectival nouns or quasi-adjectives (keiyodoshi)', '形容動詞'],
    ['adjective (keiyoushi)', '形容詞'],
    ['adjective (keiyoushi) - yoi/ii class', '形容詞（よい・いい型）'],
    ['adverb (fukushi)', '副詞'],
    ["adverb taking the 'to' particle", '副詞（「と」を伴う）'],
    ['archaic/formal form of na-adjective', '形容動詞（文語・改まった形）'],
    ['auxiliary', '補助語'],
    ['auxiliary adjective', '補助形容詞'],
    ['auxiliary verb', '助動詞'],
    ['conjunction', '接続詞'],
    ['copula', 'コピュラ（断定の助動詞）'],
    ['counter', '助数詞'],
    ['expressions (phrases, clauses, etc.)', '表現'],
    ['interjection (kandoushi)', '感動詞'],
    ['intransitive verb', '自動詞'],
    ['irregular nu verb', 'ナ行変格活用動詞'],
    ['irregular ru verb, plain form ends with -ri', 'ラ行変格活用動詞'],
    ['noun (common) (futsuumeishi)', '普通名詞'],
    ['noun or participle which takes the aux. verb suru', 'サ変名詞'],
    ['noun or verb acting prenominally', '連体修飾語'],
    ['noun, used as a prefix', '名詞（接頭語的用法）'],
    ['noun, used as a suffix', '名詞（接尾語的用法）'],
    ["nouns which may take the genitive case particle 'no'", '名詞（「の」を伴う）'],
    ['numeric', '数詞'],
    ['particle', '助詞'],
    ['pre-noun adjectival (rentaishi)', '連体詞'],
    ['prefix', '接頭辞'],
    ['pronoun', '代名詞'],
    ['su verb - precursor to the modern suru', 'サ行変格活用動詞（文語）'],
    ['suffix', '接尾辞'],
    ['suru verb - included', 'サ行変格活用動詞'],
    ['suru verb - special class', 'サ行変格活用動詞（特殊活用）'],
    ['transitive verb', '他動詞'],
    ['unclassified', '未分類'],
    ['verb unspecified', '動詞（活用未分類）'],
]);

const rows = new Map([
    ['u', 'ワ'], ['ku', 'カ'], ['gu', 'ガ'], ['su', 'サ'], ['zu', 'ザ'], ['tsu', 'タ'],
    ['dzu', 'ダ'], ['nu', 'ナ'], ['hu/fu', 'ハ'], ['bu', 'バ'], ['mu', 'マ'], ['yu', 'ヤ'], ['ru', 'ラ'],
]);

function japanesePos(tag) {
    const exact = labels.get(tag);
    if (exact) return exact;

    const godan = /^Godan verb with '([^']+)' ending$/u.exec(tag);
    if (godan && rows.has(godan[1])) return rows.get(godan[1]) + '行五段動詞';
    const classical = /^(Yodan verb|Nidan verb \((upper|lower) class\)) with '([^']+)' ending \(archaic\)$/u.exec(tag);
    if (classical && rows.has(classical[3])) {
        const group = classical[1] === 'Yodan verb' ? '四段' : classical[2] === 'upper' ? '上二段' : '下二段';
        return rows.get(classical[3]) + '行' + group + '動詞（文語）';
    }
    return '未分類';
}

module.exports = { japanesePos };
