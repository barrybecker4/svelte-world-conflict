import { describe, expect, it } from 'vitest';
import { shouldShowQuestionUnit } from './shouldShowQuestionUnit';

describe('shouldShowQuestionUnit', () => {
    it('hides obvious count nouns', () => {
        expect(shouldShowQuestionUnit('people')).toBe(false);
        expect(shouldShowQuestionUnit('stars')).toBe(false);
    });

    it('shows rates and compound units', () => {
        expect(shouldShowQuestionUnit('hamburgers/year')).toBe(true);
        expect(shouldShowQuestionUnit('km')).toBe(true);
        expect(shouldShowQuestionUnit('emails/day')).toBe(true);
    });
});
