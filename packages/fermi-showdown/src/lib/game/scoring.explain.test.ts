import { describe, expect, it } from 'vitest';
import { buildScoringTutorialBullets } from './scoringExplain';

describe('scoringExplain tutorial copy', () => {
    const bullets = buildScoringTutorialBullets();

    it('includes key scoring constants from scoringSpec', () => {
        const joined = bullets.join(' ');
        expect(joined).toContain('60');
        expect(joined).toContain('40');
        expect(joined).toContain('24');
        expect(joined).toContain('0.1');
        expect(joined).toContain('20');
        expect(joined).toContain('Winkler');
    });

    it('states accuracy formula', () => {
        const accuracyCard = bullets.find((b) => b.includes('log₁₀'));
        expect(accuracyCard).toBeDefined();
    });
});
