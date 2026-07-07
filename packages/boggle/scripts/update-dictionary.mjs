#!/usr/bin/env node
/**
 * Regenerate src/lib/game/data/words.txt from English OpenList.
 * Source: https://huggingface.co/datasets/ryanjosephkamp/english-openlist (MIT)
 * Words are Merriam-Webster Collegiate–aligned; acronyms and abbreviations excluded.
 * Additional proper nouns and acronyms are removed via word-exclusions.txt.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const MIN_LEN = 3;
const MAX_LEN = 12;
const SOURCE_URL =
    'https://huggingface.co/datasets/ryanjosephkamp/english-openlist/resolve/main/data/merged_valid_words.txt';
const dataDir = join(dirname(fileURLToPath(import.meta.url)), '../src/lib/game/data');
const outPath = join(dataDir, 'words.txt');
const exclusionsPath = join(dataDir, 'word-exclusions.txt');

function loadExclusions() {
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
const words = new Set();
for (const line of (await res.text()).split('\n')) {
    const w = line.trim().toLowerCase();
    if (w.length < MIN_LEN || w.length > MAX_LEN) continue;
    if (!/^[a-z]+$/.test(w)) continue;
    const upper = w.toUpperCase();
    if (exclusions.has(upper)) continue;
    words.add(upper);
}

const sorted = [...words].sort();
writeFileSync(outPath, sorted.join('\n') + '\n');
console.log(
    `Wrote ${sorted.length} words to ${outPath} (excluded ${exclusions.size} proper nouns/acronyms)`
);
