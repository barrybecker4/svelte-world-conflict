import { describe, expect, it } from 'vitest';
import { getAiDifficultyDisplayValue } from '../aiDifficultyDisplay';

describe('getAiDifficultyDisplayValue', () => {
    it('returns custom for preset AI companies', () => {
        expect(getAiDifficultyDisplayValue({ aiCompanyPreset: 'google', aiDifficulty: 'medium' })).toBe('custom');
    });

    it('returns stored difficulty when no preset is selected', () => {
        expect(getAiDifficultyDisplayValue({ aiDifficulty: 'hard' })).toBe('hard');
        expect(getAiDifficultyDisplayValue({})).toBe('medium');
    });
});
