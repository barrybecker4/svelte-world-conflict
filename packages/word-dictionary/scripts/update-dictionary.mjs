#!/usr/bin/env node
/**
 * Regenerate length-split word lists from English OpenList.
 * Source: https://huggingface.co/datasets/ryanjosephkamp/english-openlist (MIT)
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SOURCE_URL =
    'https://huggingface.co/datasets/ryanjosephkamp/english-openlist/resolve/main/data/merged_valid_words.txt';
const dataDir = join(dirname(fileURLToPath(import.meta.url)), '../src/data');
const exclusionsPath = join(dataDir, 'word-exclusions.txt');

const buckets = [
    { min: 2, max: 2, out: join(dataDir, 'words-2.txt') },
    { min: 3, max: 12, out: join(dataDir, 'words-3-12.txt') },
    { min: 13, max: 15, out: join(dataDir, 'words-13-15.txt') }
];

function loadExclusions() {
    if (!existsSync(exclusionsPath)) return new Set();
    const text = readFileSync(exclusionsPath, 'utf8');
    const excluded = new Set();
    for (const line of text.split('\n')) {
        const w = line.trim();
        if (!w || w.startsWith('#')) continue;
        excluded.add(w.toUpperCase());
    }
    return excluded;
}

const res = await fetch(SOURCE_URL);
if (!res.ok) {
    console.error(`Failed to download dictionary (${res.status})`);
    process.exit(1);
}

const exclusions = loadExclusions();
const sets = buckets.map(() => new Set());

for (const line of (await res.text()).split('\n')) {
    const w = line.trim().toLowerCase();
    if (!/^[a-z]+$/.test(w)) continue;
    const upper = w.toUpperCase();
    if (exclusions.has(upper)) continue;
    for (let i = 0; i < buckets.length; i++) {
        const { min, max } = buckets[i];
        if (w.length >= min && w.length <= max) {
            sets[i].add(upper);
        }
    }
}

for (let i = 0; i < buckets.length; i++) {
    const sorted = [...sets[i]].sort();
    writeFileSync(buckets[i].out, sorted.join('\n') + (sorted.length ? '\n' : ''));
    console.log(`Wrote ${sorted.length} words to ${buckets[i].out}`);
}

console.log(`Excluded ${exclusions.size} proper nouns/acronyms`);
