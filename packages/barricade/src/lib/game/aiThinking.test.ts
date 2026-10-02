import { describe, expect, it } from 'vitest';
import { aiThinkingFraction } from './ai';

describe('aiThinkingFraction', () => {
    it('creeps while preparing and stays under the search budget', () => {
        expect(aiThinkingFraction('preparing', 0, 0, 1)).toBe(0);
        const later = aiThinkingFraction('preparing', 48, 0, 1);
        expect(later).toBeGreaterThan(0);
        expect(later).toBeLessThan(0.15);
    });

    it('advances across root moves and does not finish early', () => {
        const start = aiThinkingFraction('searching', 0, 0, 2);
        const midBranch = aiThinkingFraction('searching', 40, 0, 2);
        const nextRoot = aiThinkingFraction('searching', 0, 1, 2);
        expect(start).toBeCloseTo(0.15);
        expect(midBranch).toBeGreaterThan(start);
        expect(nextRoot).toBeGreaterThan(midBranch);
        expect(aiThinkingFraction('searching', 1000, 1, 2)).toBeLessThan(1);
    });
});
