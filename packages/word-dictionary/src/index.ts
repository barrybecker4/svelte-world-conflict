import words2Text from './data/words-2.txt?raw';
import words312Text from './data/words-3-12.txt?raw';
import words1315Text from './data/words-13-15.txt?raw';

export interface TrieNode {
    children: Map<string, TrieNode>;
    isWord: boolean;
}

export type WordLengthPreset = 'boggle' | 'babble';

export interface LoadWordSetOptions {
    minLength?: number;
    maxLength?: number;
    preset?: WordLengthPreset;
}

const PRESET_RANGES: Record<WordLengthPreset, { min: number; max: number }> = {
    boggle: { min: 3, max: 12 },
    babble: { min: 2, max: 15 }
};

function parseWords(text: string): string[] {
    return text
        .split('\n')
        .map(w => w.trim().toUpperCase())
        .filter(w => w.length > 0);
}

function createTrieNode(): TrieNode {
    return { children: new Map(), isWord: false };
}

function buildTrie(words: Iterable<string>): TrieNode {
    const root = createTrieNode();
    for (const word of words) {
        let node = root;
        for (const ch of word) {
            if (!node.children.has(ch)) {
                node.children.set(ch, createTrieNode());
            }
            node = node.children.get(ch)!;
        }
        node.isWord = true;
    }
    return root;
}

function resolveRange(options: LoadWordSetOptions = {}): { min: number; max: number } {
    if (options.preset) {
        return PRESET_RANGES[options.preset];
    }
    return {
        min: options.minLength ?? 2,
        max: options.maxLength ?? 15
    };
}

function wordsInRange(min: number, max: number): string[] {
    const out: string[] = [];
    if (min <= 2 && max >= 2) {
        out.push(...parseWords(words2Text));
    }
    if (min <= 12 && max >= 3) {
        for (const w of parseWords(words312Text)) {
            if (w.length >= min && w.length <= max) out.push(w);
        }
    }
    if (min <= 15 && max >= 13) {
        for (const w of parseWords(words1315Text)) {
            if (w.length >= min && w.length <= max) out.push(w);
        }
    }
    return out;
}

const cache = new Map<string, { set: Set<string>; trie: TrieNode }>();
let testOverride: Set<string> | null = null;

function cacheKey(min: number, max: number): string {
    return `${min}-${max}`;
}

function loadCached(min: number, max: number): { set: Set<string>; trie: TrieNode } {
    if (testOverride) {
        return { set: testOverride, trie: buildTrie(testOverride) };
    }
    const key = cacheKey(min, max);
    let entry = cache.get(key);
    if (!entry) {
        const set = new Set(wordsInRange(min, max));
        entry = { set, trie: buildTrie(set) };
        cache.set(key, entry);
    }
    return entry;
}

export function loadWordSet(options: LoadWordSetOptions = {}): Set<string> {
    const { min, max } = resolveRange(options);
    return loadCached(min, max).set;
}

export function getTrieRoot(options: LoadWordSetOptions = {}): TrieNode {
    const { min, max } = resolveRange(options);
    return loadCached(min, max).trie;
}

export function isKnownWord(word: string, options: LoadWordSetOptions = {}): boolean {
    const { min, max } = resolveRange(options);
    const upper = word.toUpperCase();
    if (upper.length < min || upper.length > max) return false;
    return loadCached(min, max).set.has(upper);
}

export function normalizeWordInput(raw: string): string {
    return raw
        .trim()
        .toUpperCase()
        .replace(/[^A-Z]/g, '');
}

/** For tests: inject a small dictionary without loading the full word list. */
export function setDictionaryForTests(words: string[] | null): void {
    testOverride = words ? new Set(words.map(w => w.toUpperCase())) : null;
    cache.clear();
}

export const forBoggle: LoadWordSetOptions = { preset: 'boggle' };
export const forBabble: LoadWordSetOptions = { preset: 'babble' };
