import wordsText from './data/words.txt?raw';
import { MIN_WORD_LENGTH } from './constants';

/** English words (length 3–12). Source: English OpenList (Merriam-Webster Collegiate–aligned; no acronyms). MIT. */
let dictionary: Set<string> | null = null;

export interface TrieNode {
    children: Map<string, TrieNode>;
    isWord: boolean;
}

let trie: TrieNode | null = null;

function createTrieNode(): TrieNode {
    return { children: new Map(), isWord: false };
}

function loadDictionary(): Set<string> {
    if (dictionary) return dictionary;
    dictionary = new Set(
        wordsText
            .split('\n')
            .map(w => w.trim().toUpperCase())
            .filter(w => w.length >= MIN_WORD_LENGTH)
    );
    return dictionary;
}

function loadTrie(): TrieNode {
    if (trie) return trie;
    trie = createTrieNode();
    for (const word of loadDictionary()) {
        let node = trie;
        for (const ch of word) {
            if (!node.children.has(ch)) {
                node.children.set(ch, createTrieNode());
            }
            node = node.children.get(ch)!;
        }
        node.isWord = true;
    }
    return trie;
}

export function getTrieRoot(): TrieNode {
    return loadTrie();
}

export function isKnownWord(word: string): boolean {
    return loadDictionary().has(word.toUpperCase());
}

export function normalizeWordInput(raw: string): string {
    return raw
        .trim()
        .toUpperCase()
        .replace(/[^A-Z]/g, '');
}

/** For tests: inject a small dictionary without loading the full word list. */
export function setDictionaryForTests(words: string[] | null): void {
    dictionary = words ? new Set(words.map(w => w.toUpperCase())) : null;
    trie = null;
}
