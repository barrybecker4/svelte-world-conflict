import { describe, expect, it } from 'vitest';
import { parseDiceExpression, rollDie, rollDiceExpression } from './dice';

function rngFromSequence(...values: number[]): () => number {
    let i = 0;
    return () => values[i++] ?? 0;
}

describe('rollDie', () => {
    it('maps rng bounds to 1 and sides', () => {
        expect(rollDie(6, () => 0)).toBe(1);
        expect(rollDie(6, () => 0.999)).toBe(6);
    });
});

describe('parseDiceExpression', () => {
    it('parses simple and modified expressions', () => {
        expect(parseDiceExpression('1d8')).toEqual({ count: 1, sides: 8, modifier: 0 });
        expect(parseDiceExpression('2d6+3')).toEqual({ count: 2, sides: 6, modifier: 3 });
        expect(parseDiceExpression('1d20-1')).toEqual({ count: 1, sides: 20, modifier: -1 });
    });

    it('returns null for invalid expressions', () => {
        expect(parseDiceExpression('d20')).toBeNull();
        expect(parseDiceExpression('')).toBeNull();
    });
});

describe('rollDiceExpression', () => {
    it('rolls with deterministic rng', () => {
        expect(rollDiceExpression('1d6', () => 0)).toBe(1);
        expect(rollDiceExpression('2d6+1', rngFromSequence(0, 0.5))).toBe(1 + 4 + 1);
    });
});
