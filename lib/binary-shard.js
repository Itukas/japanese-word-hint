'use strict';

const { createHash } = require('node:crypto');
const { deserialize, serialize } = require('node:v8');
const { open, readFile, writeFile } = require('node:fs/promises');
const { promisify } = require('node:util');
const { deflateRaw, inflateRaw } = require('node:zlib');

const deflate = promisify(deflateRaw);
const inflate = promisify(inflateRaw);
const BLOCK_BYTES = 64 * 1024;
const TOP = 20;
const TOP_WITH_OVERFLOW = TOP + 1;

function compactEntry(entry) {
    const { id, word, rank, reading, romaji, pos, phonetic, pronunciations, korean } = entry;
    const summary = { id, word, rank, reading, romaji, pos, phonetic, pronunciations };
    if (korean) summary.korean = { pronunciation: korean.pronunciation, pos: korean.pos };
    return summary;
}

class BinaryShard {
    constructor(rows) {
        const postings = [];
        const offsets = new Uint32Array(rows.length + 1);
        const details = [];
        const summaries = [];
        const summaryOffsets = new Uint32Array(rows.length + 1);
        for (const [row, { entry, keys }] of rows.entries()) {
            for (const [key, match] of keys) postings.push({ key, match, row, order: postings.length });
            const bytes = Buffer.from(JSON.stringify(entry));
            offsets[row + 1] = offsets[row] + bytes.length;
            details.push(bytes);
            const summary = Buffer.from(JSON.stringify(compactEntry(entry)));
            summaryOffsets[row + 1] = summaryOffsets[row] + summary.length;
            summaries.push(summary);
        }
        this.offsets = offsets;
        this.summaryOffsets = summaryOffsets;
        this.summaries = Buffer.concat(summaries, summaryOffsets[rows.length]);
        this.details = Buffer.concat(details, offsets[rows.length]);

        postings.sort((a, b) => a.key < b.key ? -1 : a.key > b.key ? 1 : a.order - b.order);
        // Store keys as UTF-16LE so binary lookup uses the same order and prefix
        // semantics as JavaScript strings, including supplementary characters.
        this.postings = new Uint32Array(postings.length * 5);
        const strings = [];
        let size = 0;
        for (const [i, { key, match, row, order }] of postings.entries()) {
            const bytes = Buffer.from(key + match, 'utf16le');
            this.postings.set([size, key.length, match.length, row, order], i * 5);
            strings.push(bytes);
            size += bytes.length;
        }
        this.strings = Buffer.concat(strings, size);
        this.top = new Map();
        this.buildTop(postings);
        this.bytes = this.details.length + this.offsets.byteLength + this.summaries.length +
            this.summaryOffsets.byteLength + this.postings.byteLength + this.strings.length
            + [...this.top].reduce((total, [key, ids]) => total + key.length * 2 + ids.byteLength + 96, 0);
    }

    buildTop(postings) {
        const top = this.top;
        function visit(start, end, depth) {
            while (start < end && postings[start].key.length < depth) start++;
            for (let first = start; first + TOP < end;) {
                const prefix = postings[first].key.slice(0, depth);
                let last = first + 1;
                while (last < end && postings[last].key.startsWith(prefix)) last++;
                if (last - first > TOP) {
                    const firstByRow = new Map();
                    for (let i = first; i < last; i++) {
                        const previous = firstByRow.get(postings[i].row);
                        if (previous === undefined || postings[i].order < postings[previous].order) {
                            firstByRow.set(postings[i].row, i);
                        }
                    }
                    const best = [...firstByRow.values()].sort((a, b) => postings[a].order - postings[b].order);
                    top.set(prefix, Uint32Array.from(best.slice(0, TOP_WITH_OVERFLOW)));
                    // Large duplicate groups may contain many identical long keys.
                    if (postings[first].key !== postings[last - 1].key && depth < 16) visit(first, last, depth + 1);
                }
                first = last;
            }
        }
        visit(0, postings.length, 1);
    }

    compare(index, key) {
        const offset = index * 5;
        const byteOffset = this.postings[offset];
        const length = this.postings[offset + 1];
        for (let i = 0; i < length && i < key.length; i++) {
            const difference = this.strings.readUInt16LE(byteOffset + i * 2) - key.charCodeAt(i);
            if (difference) return difference;
        }
        return length < key.length ? -1 : 0;
    }

    ordered(prefix, exact) {
        const postings = this.postings;
        let start = 0;
        let end = postings.length / 5;
        while (start < end) {
            const middle = (start + end) >>> 1;
            if (this.compare(middle, prefix) < 0) start = middle + 1;
            else end = middle;
        }
        const matches = [];
        for (let i = start; i < postings.length / 5 && this.compare(i, prefix) === 0; i++) {
            if (exact && postings[i * 5 + 1] !== prefix.length) break;
            matches.push(i);
        }
        return matches.sort((a, b) => postings[a * 5 + 4] - postings[b * 5 + 4]);
    }

    async storeDetails(file) {
        const blocks = [];
        const batches = [];
        for (let row = 0; row + 1 < this.offsets.length;) {
            const first = row++;
            const start = this.offsets[first];
            while (row + 1 < this.offsets.length && this.offsets[row + 1] - start <= BLOCK_BYTES) row++;
            batches.push({ first, start, end: this.offsets[row] });
        }

        const compressed = [];
        let position = 0;
        for (let i = 0; i < batches.length; i += 8) {
            const parts = await Promise.all(batches.slice(i, i + 8).map(async ({ first, start, end }) => {
                const bytes = await deflate(this.details.subarray(start, end), { level: 1 });
                return { first, start, size: end - start, bytes, hash: sha256(bytes) };
            }));
            for (const { bytes, ...block } of parts) {
                blocks.push({ ...block, position, length: bytes.length });
                compressed.push(bytes);
                position += bytes.length;
            }
        }
        await writeFile(file, compressed.length ? Buffer.concat(compressed, position) : Buffer.alloc(0), { flag: 'wx' });
        this.file = file;
        this.blocks = blocks;
        this.bytes += blocks.length * 192 - this.details.length;
        this.details = undefined;
    }

    async saveIndex(file) {
        const bytes = serialize(this);
        await writeFile(file, bytes, { flag: 'wx' });
        return { file, hash: sha256(bytes) };
    }

    static async readIndex({ file, hash }) {
        const bytes = await readFile(file);
        if (sha256(bytes) !== hash) throw new Error('Local dictionary index failed SHA256 verification');
        return Object.assign(Object.create(BinaryShard.prototype), deserialize(bytes));
    }

    blockFor(row) {
        let lo = 0;
        let hi = this.blocks.length;
        while (lo + 1 < hi) {
            const middle = (lo + hi) >>> 1;
            if (this.blocks[middle].first <= row) lo = middle;
            else hi = middle;
        }
        return this.blocks[lo];
    }

    detailReader(row) {
        const start = this.offsets[row];
        const end = this.offsets[row + 1];
        if (this.details) {
            const bytes = Buffer.from(this.details.subarray(start, end));
            return () => JSON.parse(bytes);
        }
        const { file } = this;
        const block = this.blockFor(row);
        return async () => {
            const handle = await open(file);
            try {
                const bytes = await readBlock(handle, block);
                return JSON.parse(bytes.toString('utf8', start - block.start, end - block.start));
            } finally {
                await handle.close();
            }
        };
    }

    async materialize(results, cancelled) {
        if (!results.length) return [];
        if (!this.file) {
            return results.map(({ row, match }) => ({
                entry: JSON.parse(this.details.toString('utf8', this.offsets[row], this.offsets[row + 1])),
                match
            }));
        }
        const handle = await open(this.file);
        try {
            const matches = [];
            let loaded;
            let bytes;
            // Results are in original row order, so keep the current block only.
            for (const { row, match } of results) {
                if (cancelled?.isCancellationRequested) return [];
                const block = this.blockFor(row);
                if (block !== loaded) {
                    bytes = await readBlock(handle, block);
                    loaded = block;
                }
                matches.push({
                    entry: JSON.parse(bytes.toString('utf8', this.offsets[row] - block.start, this.offsets[row + 1] - block.start)),
                    match
                });
            }
            return matches;
        } finally {
            await handle.close();
        }
    }

    search(prefix, exact, options) {
        const { limit = Infinity, accept, compact = false, cancelled } = options ?? {};
        const top = !exact && limit <= TOP_WITH_OVERFLOW && this.top.get(prefix);
        const seen = new Set();
        const results = [];
        const take = indices => {
            for (const index of indices) {
                if (results.length >= limit || cancelled?.isCancellationRequested) return;
                const off = index * 5;
                const row = this.postings[off + 3];
                if (seen.has(row)) continue;
                seen.add(row);
                const start = this.postings[off] + this.postings[off + 1] * 2;
                const match = this.strings.toString('utf16le', start, start + this.postings[off + 2] * 2);
                const entry = compact || accept
                    ? JSON.parse(this.summaries.toString('utf8', this.summaryOffsets[row], this.summaryOffsets[row + 1]))
                    : undefined;
                if (accept && !accept(entry, match)) continue;
                results.push(compact
                    ? { entry, match, resolve: this.detailReader(row) }
                    : { row, match });
            }
        };
        if (top) take(top);
        if (results.length < limit && !cancelled?.isCancellationRequested) take(this.ordered(prefix, exact));
        return compact ? results : this.materialize(results, cancelled);
    }
}

function sha256(bytes) {
    return createHash('sha256').update(bytes).digest('hex');
}

async function readBlock(handle, block) {
    const bytes = Buffer.allocUnsafe(block.length);
    let offset = 0;
    while (offset < bytes.length) {
        const { bytesRead } = await handle.read(bytes, offset, bytes.length - offset, block.position + offset);
        if (!bytesRead) throw new Error('Incomplete local dictionary detail block');
        offset += bytesRead;
    }
    if (sha256(bytes) !== block.hash) throw new Error('Local dictionary detail block failed SHA256 verification');
    return inflate(bytes, { maxOutputLength: block.size });
}

module.exports = { BinaryShard };
