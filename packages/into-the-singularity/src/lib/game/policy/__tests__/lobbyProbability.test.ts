import { describe, it, expect } from 'vitest';
import { calculateEffectiveProbability } from '../lobbyProbability';

describe('calculateEffectiveProbability', () => {
    it('returns base probability when no votes', () => {
        const result = calculateEffectiveProbability(0.4, new Map(), 3);
        expect(result).toBe(0.4);
    });

    it('increases probability when all vote yes with lobby money', () => {
        const votes = new Map([
            ['p1', { vote: 'yes' as const, lobbyDollars: 100_000 }],
            ['p2', { vote: 'yes' as const, lobbyDollars: 100_000 }],
            ['p3', { vote: 'yes' as const, lobbyDollars: 100_000 }]
        ]);
        const result = calculateEffectiveProbability(0.4, votes, 3);
        expect(result).toBeGreaterThan(0.4);
        expect(result).toBeCloseTo(0.733, 2);
    });

    it('decreases probability when one yes with little vs one no with more', () => {
        const votes = new Map([
            ['p1', { vote: 'yes' as const, lobbyDollars: 10_000 }],
            ['p2', { vote: 'no' as const, lobbyDollars: 100_000 }]
        ]);
        const result = calculateEffectiveProbability(0.4, votes, 2);
        expect(result).toBeLessThan(0.4);
        expect(result).toBeCloseTo(0.059, 2);
    });

    it('clamps result to [0.01, 0.99]', () => {
        const votesHeavyNo = new Map([
            ['p1', { vote: 'no' as const, lobbyDollars: 10_000_000 }],
            ['p2', { vote: 'yes' as const, lobbyDollars: 0 }]
        ]);
        const result = calculateEffectiveProbability(0.1, votesHeavyNo, 2);
        expect(result).toBeGreaterThanOrEqual(0.01);
        expect(result).toBeLessThanOrEqual(0.99);
    });

    it('example from spec: A yes 1M, B yes 0, C no 100k', () => {
        const votes = new Map([
            ['A', { vote: 'yes' as const, lobbyDollars: 1_000_000 }],
            ['B', { vote: 'yes' as const, lobbyDollars: 0 }],
            ['C', { vote: 'no' as const, lobbyDollars: 100_000 }]
        ]);
        const result = calculateEffectiveProbability(0.4, votes, 3);
        expect(result).toBeGreaterThan(0.6);
        expect(result).toBeLessThan(0.7);
    });

    it('handles single voter', () => {
        const votes = new Map([['p1', { vote: 'yes' as const, lobbyDollars: 50_000 }]]);
        const result = calculateEffectiveProbability(0.5, votes, 1);
        expect(result).toBeGreaterThan(0.5);
    });

    it('throws when numPlayers < 1 and there are votes', () => {
        const votes = new Map([['p1', { vote: 'yes' as const, lobbyDollars: 10_000 }]]);
        expect(() => calculateEffectiveProbability(0.5, votes, 0)).toThrow(RangeError);
        expect(() => calculateEffectiveProbability(0.5, votes, -1)).toThrow(RangeError);
    });

    it('when all lobby dollars are zero, balanced yes/no votes keep the base probability', () => {
        const votes = new Map([
            ['p1', { vote: 'yes' as const, lobbyDollars: 0 }],
            ['p2', { vote: 'no' as const, lobbyDollars: 0 }]
        ]);
        expect(calculateEffectiveProbability(0.37, votes, 2)).toBe(0.37);
    });

    it('when all lobby dollars are zero, extra yes votes raise probability', () => {
        const votes = new Map([
            ['p1', { vote: 'yes' as const, lobbyDollars: 0 }],
            ['p2', { vote: 'yes' as const, lobbyDollars: 0 }]
        ]);
        const result = calculateEffectiveProbability(0.45, votes, 3);
        expect(result).toBeCloseTo(0.45 + 2 / (2 * 3), 10);
    });

    it('ignores abstain votes (same odds as if they never voted)', () => {
        const withAbstain = new Map([
            ['p1', { vote: 'yes' as const, lobbyDollars: 0 }],
            ['p2', { vote: 'abstain' as const, lobbyDollars: 0 }],
            ['p3', { vote: 'abstain' as const, lobbyDollars: 0 }]
        ]);
        const yesOnly = new Map([['p1', { vote: 'yes' as const, lobbyDollars: 0 }]]);
        expect(calculateEffectiveProbability(0.4, withAbstain, 3)).toBe(
            calculateEffectiveProbability(0.4, yesOnly, 3)
        );
    });

    it('returns base probability when every recorded vote is abstain', () => {
        const votes = new Map([
            ['p1', { vote: 'abstain' as const, lobbyDollars: 0 }],
            ['p2', { vote: 'abstain' as const, lobbyDollars: 0 }]
        ]);
        expect(calculateEffectiveProbability(0.55, votes, 2)).toBe(0.55);
    });

    it('throws when baseProbability is not finite', () => {
        const votes = new Map([['p1', { vote: 'yes' as const, lobbyDollars: 1 }]]);
        expect(() => calculateEffectiveProbability(Number.NaN, votes, 1)).toThrow(RangeError);
    });

    it('throws when a vote has non-finite lobbyDollars', () => {
        const votes = new Map([['p1', { vote: 'yes' as const, lobbyDollars: Number.NaN }]]);
        expect(() => calculateEffectiveProbability(0.5, votes, 1)).toThrow(RangeError);
    });
});
