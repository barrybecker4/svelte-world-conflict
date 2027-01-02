import { normalizeWordInput } from './dictionary.js';

/** Attach the rejected word to known validation reasons for clearer UI feedback. */
export function formatWordRejectMessage(rawWord: string, reason: string): string {
    const word = normalizeWordInput(rawWord) || rawWord.trim().toUpperCase();
    if (!word) return reason;

    switch (reason) {
        case 'Not in dictionary':
            return `"${word}" is not in the dictionary`;
        case 'Not on board':
            return `"${word}" is not on the board`;
        case 'Already submitted':
            return `"${word}" was already submitted`;
        case 'Words must be at least 3 letters':
            return `"${word}" must be at least 3 letters`;
        default:
            return reason.includes(word) ? reason : `"${word}": ${reason}`;
    }
}
