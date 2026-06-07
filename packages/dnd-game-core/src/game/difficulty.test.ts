import { describe, expect, it } from 'vitest';
import { wwikDcForDifficulty } from './difficulty';

describe('wwikDcForDifficulty', () => {
    it('returns fixed DC per difficulty tier', () => {
        expect(wwikDcForDifficulty('easy')).toBe(10);
        expect(wwikDcForDifficulty('medium')).toBe(13);
        expect(wwikDcForDifficulty('hard')).toBe(16);
    });
});
