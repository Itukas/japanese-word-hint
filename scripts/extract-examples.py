"""Match one Tatoeba Japanese sentence to each unambiguous JMdict entry."""

import argparse
import bz2
from collections import defaultdict
from hashlib import file_digest
from io import TextIOWrapper
import json
from pathlib import Path
import re
import tarfile


INDEX_TERM = re.compile(
    r"(?P<word>[^()[\]{}~|]*)"
    r"(?:\((?P<reading>[^()]*)\))?"
    r"(?:\[(?P<sense>\d+)\])?"
    r"(?:\{(?P<form>[^{}]+)\})?"
    r"(?P<checked>~)?(?:\|\d+)?"
)


def read_sentences(path):
    sentences = {}
    with bz2.open(path, "rt", encoding="utf-8") as rows:
        for line in rows:
            sentence_id, language, text, author, *_ = line.rstrip("\r\n").split("\t")
            if language == "jpn" and author and author != r"\N" and 5 <= len(text) <= 80:
                sentences[sentence_id] = (text, author)
    return sentences


def choose_examples(indices, sentences, entries):
    by_id = {entry["id"]: entry for entry in entries}
    by_word = defaultdict(list)
    for entry in entries:
        for word in set(entry["spellings"]):
            by_word[word].append(entry)

    selected = {}
    with tarfile.open(indices, "r:bz2") as archive:
        with TextIOWrapper(archive.extractfile("jpn_indices.csv"), encoding="utf-8") as rows:
            for line in rows:
                sentence_id, _, tokens = line.rstrip("\r\n").split("\t", 2)
                if sentence_id not in sentences:
                    continue
                text, author = sentences[sentence_id]
                for token in tokens.split():
                    match = INDEX_TERM.fullmatch(token)
                    if match is None:
                        continue
                    word, reading, sense, form, checked = match.groups()
                    if not (form or word) or (form or word) not in text:
                        continue
                    if reading and reading.startswith("#"):
                        entry = by_id.get(reading[1:])
                        if entry is None:
                            continue
                    else:
                        candidates = by_word.get(word, [])
                        if reading:
                            candidates = [item for item in candidates if reading in item["readings"]]
                        if len(candidates) != 1:
                            continue
                        entry = candidates[0]

                    priority = (
                        bool(sense and int(sense) != 1),
                        not checked,
                        not 8 <= len(text) <= 45,
                        abs(len(text) - 17),
                        int(sentence_id),
                    )
                    key = entry["id"]
                    previous = selected.get(key)
                    if previous is None or priority < previous[0]:
                        selected[key] = (priority, {"id": int(sentence_id), "text": text, "author": author})
    return {entry_id: selected[entry_id][1] for entry_id in sorted(selected, key=int)}


def sha256(path):
    with path.open("rb") as stream:
        return file_digest(stream, "sha256").hexdigest()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dictionary", type=Path)
    parser.add_argument("indices", type=Path)
    parser.add_argument("sentences", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    with args.dictionary.open(encoding="utf-8-sig") as stream:
        entries = json.load(stream)["entries"]
    examples = choose_examples(args.indices, read_sentences(args.sentences), entries)
    source = {
        "name": "Tatoeba",
        "url": "https://tatoeba.org/en/downloads",
        "license": "CC BY 2.0 France",
        "license_url": "https://creativecommons.org/licenses/by/2.0/fr/",
        "indices_url": "https://downloads.tatoeba.org/exports/jpn_indices.tar.bz2",
        "indices_sha256": sha256(args.indices),
        "sentences_url": "https://downloads.tatoeba.org/exports/per_language/jpn/jpn_sentences_detailed.tsv.bz2",
        "sentences_sha256": sha256(args.sentences),
        "matched_entries": len(examples),
    }
    with args.output.open("w", encoding="utf-8", newline="\n") as stream:
        header = json.dumps({"source": source}, ensure_ascii=False, indent=2)
        stream.write(header[:-2] + ',\n  "entries": {\n')
        for index, (key, example) in enumerate(examples.items()):
            if index:
                stream.write(",\n")
            stream.write(f'    "{key}": ' + json.dumps(example, ensure_ascii=False))
        stream.write("\n  }\n}\n")

    for entry in entries:
        if entry["word"] in {"繰り返す", "食べる", "遣る"}:
            print(entry["word"], entry["id"], examples.get(entry["id"]))
    print(f"{len(examples)} matched entries")


if __name__ == "__main__":
    main()
