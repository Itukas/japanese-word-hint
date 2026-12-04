from collections import Counter
from pathlib import Path
import json
import sqlite3
import sys
import tempfile

if len(sys.argv) != 3:
    raise SystemExit("Usage: extract-dictionary.py <source.sqlite> <dictionary.json>")
database_path = Path(sys.argv[1]).resolve()
full_path = Path(sys.argv[2]).resolve()
db = sqlite3.connect(database_path.as_uri() + "?mode=ro", uri=True)
db.row_factory = sqlite3.Row
release = "v2026-11-16"
repo = "https://github.com/tomoshi-app/tomoshi-dict-data"
original = f"{repo}/releases/download/{release}/tomoshi-dict-open.db.zst"
counts = Counter()
ja_sources = Counter()
languages = ("ja", "zh", "zh_tw", "en")

def unique(values):
    return list(dict.fromkeys(values))

def text_items(items):
    for item in items:
        text = item["text"]
        if not isinstance(text, str):
            raise ValueError(item)
        if text.strip():
            yield text

def zh_glosses(payload):
    if payload is not None:
        senses = json.loads(payload)["senses"]
        for position in sorted(senses, key=int):
            yield from text_items(senses[position].get("glosses", []))

def search_only(form):
    return any(info.startswith("search-only ") for info in form["info"])

sql = """
select e.id, e.data, e.is_common, j.source as ja_source, j.glosses as ja,
       cn.data as zh, tw.data as zh_tw, f.rank, v.level as jlpt
from entries e
left join jpn_defs j on j.entry_id=e.id
left join zh_defs cn on cn.entry_id=e.id and cn.locale='zh-CN'
left join zh_defs_zhtw tw on tw.entry_id=e.id and tw.locale='zh-TW'
left join freq_rank f on f.entry_id=e.id
left join vocab_jlpt v on v.entry_id=e.id
order by e.id
"""
temporary = tempfile.TemporaryDirectory()
entries_path = Path(temporary.name) / "entries.json.part"
with entries_path.open("w", encoding="utf-8", newline="\n") as output:
    previous_id = None
    for row in db.execute(sql):
        raw = json.loads(row["data"])
        entry_id = row["id"]
        assert entry_id == raw["id"] and entry_id != previous_id
        previous_id = entry_id

        kanji = raw["kanji"]
        kana = raw["kana"]
        normal_kana = [form for form in kana if not search_only(form)]
        main_form = next(
            (form for form in kanji if not search_only(form)), (normal_kana or kana)[0]
        )
        word = main_form["text"]
        compatible = [
            form for form in kana
            if not form["restricted_to"] or word in form["restricted_to"]
        ] if kanji and main_form in kanji else [main_form]
        if not compatible:
            fallback = (normal_kana or kana)[0]
            assert fallback["text"] in {form["text"] for form in kana}
            word, compatible = fallback["text"], [fallback]
            counts["word_reading_fallback"] += 1
        reading = next((form for form in compatible if not search_only(form)), compatible[0])["text"]

        gloss_en = (
            gloss for sense in raw["senses"] for gloss in sense["glosses"]
            if gloss["lang"] == "eng"
        )
        japanese = json.loads(row["ja"]) if row["ja"] is not None else []
        assert all(isinstance(item, str) for item in japanese)
        entry = {
            "id": entry_id,
            "word": word,
            "reading": reading,
            "spellings": unique(form["text"] for form in kanji) or unique(form["text"] for form in kana),
            "readings": unique(form["text"] for form in kana),
            "meaning_ja": unique(item for item in japanese if item.strip()),
            "meaning_zh": unique(zh_glosses(row["zh"])),
            "meaning_zh_tw": unique(zh_glosses(row["zh_tw"])),
            "meaning_en": unique(text_items(gloss_en)),
            "pos": unique(pos for sense in raw["senses"] for pos in sense["pos"]),
            "jlpt": row["jlpt"],
            "common": bool(row["is_common"]),
            "rank": row["rank"],
            "source_ja": row["ja_source"],
        }
        restrictions = {form["text"]: form["restricted_to"] for form in kana if form["restricted_to"]}
        if restrictions:
            entry["reading_restrictions"] = restrictions
        search_forms = unique(form["text"] for form in [*kanji, *kana] if search_only(form))
        if search_forms:
            entry["search_only"] = search_forms
        assert entry["reading"] in entry["readings"] and entry["word"] in {*entry["spellings"], *entry["readings"]}
        for lang in languages:
            counts[lang] += bool(entry[f"meaning_{lang}"])
        counts["all_four"] += all(entry[f"meaning_{lang}"] for lang in languages)
        counts["jlpt"] += bool(entry["jlpt"])
        counts["rank"] += row["rank"] is not None
        if entry["meaning_ja"]:
            ja_sources[row["ja_source"]] += 1

        if counts["entries"]:
            output.write(",\n")
        output.write(json.dumps(entry, ensure_ascii=False, separators=(",", ":")))
        counts["entries"] += 1

assert db.execute("select count(*) from entries").fetchone()[0] == counts["entries"]
assert set(ja_sources) == {"llm", "wiktionary"}

provenance = {
    "repository": repo,
    "release": release,
    "asset": original,
    "sha256_zstd": "793d26a8963bff8b4dc39e83190d6f1608449f25aa5a8b5f9163c44e8c39b684",
    "sha256_sqlite": "86d95f8f0760ce6cc8505c467c6b5613010a3ba8a0ea4c9e9427eb521f0e29bc",
    "notice": f"{repo}/blob/{release}/NOTICE.md",
    "license": "CC-BY-SA-4.0",
    "license_url": "https://creativecommons.org/licenses/by-sa/4.0/",
    "fields": {
        "id, word, reading, spellings, readings, common, pos, meaning_en": {
            "table": "entries", "credit": "JMdict © Electronic Dictionary Research and Development Group (EDRDG)",
            "url": "https://www.edrdg.org/edrdg/licence.html",
        },
        "meaning_ja": {"table": "jpn_defs", "source_ja": {
            "wiktionary": {"credit": "Japanese Wiktionary contributors, via Wiktextract / kaikki.org",
                           "url": "https://ja.wiktionary.org", "extractor": "https://kaikki.org/"},
            "llm": {"credit": "Tomoshi (Y1Z), LLM-generated from JMdict glosses © EDRDG",
                    "url": repo},
        }},
        "meaning_zh": {"table": "zh_defs", "credit": "Tomoshi (Y1Z), derived from JMdict © EDRDG"},
        "meaning_zh_tw": {"table": "zh_defs_zhtw", "credit": "Tomoshi (Y1Z), derived from JMdict © EDRDG"},
        "rank": {"table": "freq_rank", "credit": "Tomoshi (Y1Z), from JMdict priority markers © EDRDG"},
        "jlpt": {"table": "vocab_jlpt", "credit": "Jonathan Waller's JLPT Resources via stephenmk/yomitan-jlpt-vocab",
                 "url": "https://github.com/stephenmk/yomitan-jlpt-vocab"},
    },
    "modifications": "Tomoshi SQLite definition tables joined by JMdict entry ID and serialized to JSON. Repeated gloss strings deduplicated and senses flattened by language. Primary spellings and compatible readings selected for completion; alternate forms and reading restrictions retained. Japanese definition ruby tokens, examples, and sense notes omitted.",
}
meta = {"format_version": 1, "provenance": provenance, "stats": dict(counts) | {"ja_sources": dict(ja_sources)}}
with full_path.open("w", encoding="utf-8", newline="\n") as full, entries_path.open(encoding="utf-8") as entries:
    full.write(json.dumps(meta, ensure_ascii=False, indent=2)[:-2] + ',\n  "entries": [\n')
    for line in entries:
        full.write("    " + line)
    full.write("\n  ]\n}\n")

temporary.cleanup()
print(json.dumps(meta["stats"], ensure_ascii=False))
