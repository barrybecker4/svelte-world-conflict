import { describe, expect, it } from 'vitest';
import { getDefaultPlayerName } from '#lib/game/constants/playerDefaults.js';

describe('getDefaultPlayerName', () => {
    it('returns the first built-in name for slot 0', () => {
        expect(getDefaultPlayerName(0)).toBe('Nova');
    });

    it('returns the last built-in name before overflow', () => {
        expect(getDefaultPlayerName(9)).toBe('Stellar');
    });

    it('falls back to Player N after built-in names run out', () => {
        expect(getDefaultPlayerName(10)).toBe('Player 11');
    });
});
