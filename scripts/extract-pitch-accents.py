"""Match Kanjium accents to the primary word spelling and reading in Tomoshi."""
import json
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

def normalize(value):
    return unicodedata.normalize('NFKC', value)

raw, dictionary, output = map(Path, sys.argv[1:])
accents = defaultdict(list)
for line in raw.read_text(encoding='utf-8-sig').splitlines():
    parts = line.split('\t')
    if len(parts) != 3:
        continue
    word, reading, values = parts
    target = accents[normalize(word), normalize(reading)]
    for value in values.split(','):
        if value.strip().isascii() and value.strip().isdigit():
            number = int(value)
            if number not in target:
                target.append(number)
entries = json.loads(dictionary.read_text(encoding='utf-8-sig'))['entries']
matched = {}
for entry in entries:
    values = accents.get((normalize(entry['word']), normalize(entry['reading'])))
    if values:
        matched[entry['id']] = values
assert matched['1358280'] == [2] and len(matched) > 50000
output.write_text(json.dumps(matched, separators=(',', ':'))+'\n', encoding='utf-8')
print(len(matched), 'matched entries')
