import { describe, expect, it } from 'vitest';
import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import { isPropertyMortgaged, toMortgagedPropertyIds } from '../MortgageManager';
import { deserializeGameState } from '#lib/game/state/GameStateSerialization.js';

describe('MortgageManager', () => {
    it('reads mortgaged ids from arrays and sets', () => {
        expect(toMortgagedPropertyIds([1, 3])).toEqual([1, 3]);
        expect(toMortgagedPropertyIds(new Set([2]))).toEqual([2]);
        expect(toMortgagedPropertyIds({} as GalactopolyGameStateData['mortgagedProperties'])).toEqual([]);
    });

    it('checks mortgage status without mutating state', () => {
        const state = {
            mortgagedProperties: [5]
        } as unknown as GalactopolyGameStateData;

        expect(isPropertyMortgaged(state, 5)).toBe(true);
        expect(Array.isArray(state.mortgagedProperties)).toBe(true);
    });

    it('deserializeGameState does not mutate input', () => {
        const input = {
            mortgagedProperties: [7]
        } as unknown as GalactopolyGameStateData;

        const output = deserializeGameState(input);

        expect(Array.isArray(input.mortgagedProperties)).toBe(true);
        expect(output.mortgagedProperties instanceof Set).toBe(true);
        expect(output.mortgagedProperties.has(7)).toBe(true);
    });
});
