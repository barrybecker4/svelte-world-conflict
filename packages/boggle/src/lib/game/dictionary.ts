import {
    forBoggle,
    getTrieRoot as getSharedTrieRoot,
    isKnownWord as sharedIsKnownWord,
    normalizeWordInput,
    setDictionaryForTests,
    type TrieNode
} from 'word-dictionary';

export type { TrieNode };
export { normalizeWordInput, setDictionaryForTests };

/** English words (length 3–12). Source: English OpenList via word-dictionary. */
export function getTrieRoot(): TrieNode {
    return getSharedTrieRoot(forBoggle);
}

export function isKnownWord(word: string): boolean {
    return sharedIsKnownWord(word, forBoggle);
}
