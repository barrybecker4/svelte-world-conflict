import { describe, expect, it } from 'vitest';
import { getQuestionById } from './questionBank';
import { skewQuestionAxis, truthLogFractionFromSeed } from './questionAxisSkew';
import { calibrationScore } from './scoring';

describe('questionAxisSkew', () => {
    it('keeps log span and calibration identical for a symmetric example', () => {
        const raw = {
            id: 'skew-test',
            category: 'Test',
            difficulty: 'easy' as const,
            prompt: '',
            truth: 1e10,
            axisMin: 1e8,
            axisMax: 1e12
        };
        const skewed = skewQuestionAxis(raw, 'game-a:0:skew-test');
        expect(Math.log10(skewed.axisMax) - Math.log10(skewed.axisMin)).toBeCloseTo(4);
        const low = 5e9;
        const high = 2e10;
        expect(
            calibrationScore(low, high, raw.truth, raw.axisMin, raw.axisMax)
        ).toBe(calibrationScore(low, high, skewed.truth, skewed.axisMin, skewed.axisMax));
    });

    it('places truth outside the log middle third for known keys', () => {
        const keys = ['g:0:q', 'g:1:q', 'x:2:z', 'solo:9:abc'];
        for (const k of keys) {
            const f = truthLogFractionFromSeed(k);
            expect(f).toBeGreaterThanOrEqual(0.08);
            expect(f).toBeLessThanOrEqual(0.92);
            expect(f <= 0.3 || f >= 0.7).toBe(true);
        }
    });

    it('returns canonical rows unchanged when skew is impossible', () => {
        const q = getQuestionById('speed-light-ms');
        expect(q).toBeTruthy();
        const bad = {
            ...q!,
            truth: q!.axisMax * 2
        };
        expect(skewQuestionAxis(bad, 'any')).toBe(bad);
    });
});
