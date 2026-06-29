import wordsText from './data/words.txt?raw';
import { MIN_WORD_LENGTH } from './constants';

/** English words (words_alpha, length 3–12). Source: dwyl/english-words, Unlicense. */
let dictionary: Set<string> | null = null;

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

export function isKnownWord(word: string): boolean {
    return loadDictionary().has(word.toUpperCase());
}

export function normalizeWordInput(raw: string): string {
    return raw.trim().toUpperCase().replace(/[^A-Z]/g, '');
}

/** For tests: inject a small dictionary without loading the full word list. */
export function setDictionaryForTests(words: string[] | null): void {
    dictionary = words ? new Set(words.map(w => w.toUpperCase())) : null;
}
