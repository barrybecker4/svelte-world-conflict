import { describe, expect, it } from 'vitest';
import { adjustConfigForHunger, getAiConfig } from './aiDifficultyConfig';

describe('getAiConfig', () => {
    it('returns planHorizonDegrees 60 / 90 / 120 for easy / medium / hard', () => {
        expect(getAiConfig('easy').planHorizonDegrees).toBe(60);
        expect(getAiConfig('medium').planHorizonDegrees).toBe(90);
        expect(getAiConfig('hard').planHorizonDegrees).toBe(120);
    });

    it('gives hard the shortest voluntary cooldown and longest look-ahead / horizon', () => {
        const easy = getAiConfig('easy');
        const medium = getAiConfig('medium');
        const hard = getAiConfig('hard');

        expect(hard.minTicksBetweenTurns).toBeLessThan(medium.minTicksBetweenTurns);
        expect(medium.minTicksBetweenTurns).toBeLessThan(easy.minTicksBetweenTurns);

        expect(hard.lookAheadWidths).toBeGreaterThan(medium.lookAheadWidths);
        expect(medium.lookAheadWidths).toBeGreaterThan(easy.lookAheadWidths);

        expect(hard.planHorizonDegrees).toBeGreaterThan(medium.planHorizonDegrees);
        expect(medium.planHorizonDegrees).toBeGreaterThan(easy.planHorizonDegrees);

        expect(hard.clearanceWidths).toBeGreaterThan(medium.clearanceWidths);
        expect(hard.foodBias).toBeGreaterThan(medium.foodBias);
        expect(hard.noiseChance).toBeLessThan(medium.noiseChance);
        expect(hard.bodyAwayScale).toBeGreaterThan(medium.bodyAwayScale);
        expect(medium.bodyAwayScale).toBeGreaterThan(easy.bodyAwayScale);
    });

    it('exposes the expected hard knobs', () => {
        expect(getAiConfig('hard')).toMatchObject({
            minTicksBetweenTurns: 8,
            lookAheadWidths: 11,
            clearanceWidths: 1.6,
            foodBias: 0.7,
            noiseChance: 0.001,
            planHorizonDegrees: 120,
            bodyAwayScale: 1.75,
            threatenedFoodFloor: 0
        });
    });
});

describe('adjustConfigForHunger', () => {
    it('leaves calm configs unchanged at hunger 0', () => {
        const hard = getAiConfig('hard');
        expect(adjustConfigForHunger(hard, 0)).toBe(hard);
    });

    it('boosts food pull and lowers mutual avoidance at full hunger', () => {
        const hard = getAiConfig('hard');
        const hungry = adjustConfigForHunger(hard, 1);
        expect(hungry.foodBias).toBeGreaterThan(hard.foodBias);
        expect(hungry.noiseChance).toBeGreaterThan(hard.noiseChance);
        expect(hungry.bodyAwayScale).toBeLessThan(hard.bodyAwayScale);
        expect(hungry.threatenedFoodFloor).toBeGreaterThan(0.4);
    });
});
