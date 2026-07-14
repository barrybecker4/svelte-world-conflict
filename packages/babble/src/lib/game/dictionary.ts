import {
    forBabble,
    getTrieRoot as getSharedTrieRoot,
    isKnownWord as sharedIsKnownWord,
    setDictionaryForTests,
    type TrieNode
} from 'word-dictionary';

export type { TrieNode };
export { setDictionaryForTests };

export function getTrieRoot(): TrieNode {
    return getSharedTrieRoot(forBabble);
}

export function isKnownWord(word: string): boolean {
    return sharedIsKnownWord(word, forBabble);
}
