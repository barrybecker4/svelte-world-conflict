import { describe, expect, it } from 'vitest';
import { nearLevelUpStartFromEnv } from './devFlags';

describe('nearLevelUpStartFromEnv', () => {
    it('is enabled for local E2E test mode', () => {
        expect(nearLevelUpStartFromEnv({ E2E_TEST_MODE: 'true' })).toBe(true);
    });

    it('is enabled when explicitly requested', () => {
        expect(nearLevelUpStartFromEnv({ DND_NEAR_LEVEL_UP_START: 'true' })).toBe(true);
    });

    it('is disabled when explicitly opted out', () => {
        expect(nearLevelUpStartFromEnv({ DND_NEAR_LEVEL_UP_START: 'false' })).toBe(false);
    });

    it('is disabled in production-like env', () => {
        expect(nearLevelUpStartFromEnv({})).toBe(false);
    });
});
