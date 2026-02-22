import { describe, it, expect } from 'vitest';
import { validateGameId, GAME_ID_PREFIX } from '../gameId';

describe('validateGameId', () => {
    it('returns gameId when valid', () => {
        expect(validateGameId('its-abc123')).toBe('its-abc123');
    });

    it('returns null for empty string', () => {
        expect(validateGameId('')).toBeNull();
    });

    it('returns null for undefined', () => {
        expect(validateGameId(undefined)).toBeNull();
    });

    it('returns null when missing prefix', () => {
        expect(validateGameId('abc-123')).toBeNull();
        expect(validateGameId('other-prefix')).toBeNull();
    });
});

describe('GAME_ID_PREFIX', () => {
    it('is its-', () => {
        expect(GAME_ID_PREFIX).toBe('its-');
    });
});
