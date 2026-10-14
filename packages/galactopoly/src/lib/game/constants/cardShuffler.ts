/**
 * Card Shuffler
 * Utility for shuffling card decks
 */

import { RandomNumberGenerator, shuffleCopy } from 'multiplayer-framework/shared';

/**
 * Shuffle an array of cards
 * @param cards The array of cards to shuffle
 * @param seed Optional seed for deterministic shuffling
 * @returns A new shuffled array
 */
export function shuffleCards<T>(cards: T[], seed?: string): T[] {
    if (seed !== undefined && seed !== '') {
        const rng = new RandomNumberGenerator(seed);
        return rng.shuffle([...cards]);
    }
    return shuffleCopy(cards, Math.random);
}
