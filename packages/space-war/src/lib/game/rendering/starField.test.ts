import { describe, expect, it } from 'vitest';
import { generateStarField, getStarField } from '#lib/game/rendering/starField.js';

describe('starField', () => {
    it('generates the same stars for the same game and world size', () => {
        const a = generateStarField('game-1', 6000, 5000);
        const b = generateStarField('game-1', 6000, 5000);
        expect(a).toEqual(b);
    });

    it('generates different stars for different games', () => {
        const a = generateStarField('game-1', 6000, 5000);
        const b = generateStarField('game-2', 6000, 5000);
        expect(a[0]).not.toEqual(b[0]);
    });

    it('scales star count with arena size', () => {
        const small = generateStarField('game-1', 3000, 2500);
        const large = generateStarField('game-1', 9000, 7500);
        expect(large.length).toBeGreaterThan(small.length);
    });

    it('caches star fields by game and size', () => {
        const a = getStarField('cached-game', 6000, 5000);
        const b = getStarField('cached-game', 6000, 5000);
        expect(a).toBe(b);
    });
});
