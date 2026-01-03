/**
 * Card Shuffler
 * Utility for shuffling card decks
 */

/**
 * Shuffle an array of cards
 * @param cards The array of cards to shuffle
 * @param seed Optional seed for deterministic shuffling (not currently used)
 * @returns A new shuffled array
 */
export function shuffleCards<T>(cards: T[], seed?: string): T[] {
    // Simple shuffle - in production, use seedrandom for deterministic shuffling
    const shuffled = [...cards];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

