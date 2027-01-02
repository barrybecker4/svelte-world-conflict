import { describe, expect, it } from 'vitest';
import { shouldShowDefaultAutoStartSentence } from './waitingRoomStatusCopy.js';

describe('shouldShowDefaultAutoStartSentence', () => {
    it('hides the inline default when autoStartHint is provided (avoids duplicate copy)', () => {
        expect(
            shouldShowDefaultAutoStartSentence('The game starts when every seat is filled.')
        ).toBe(false);
    });

    it('shows the inline default when no separate hint is provided', () => {
        expect(shouldShowDefaultAutoStartSentence(undefined)).toBe(true);
        expect(shouldShowDefaultAutoStartSentence('')).toBe(true);
    });
});
