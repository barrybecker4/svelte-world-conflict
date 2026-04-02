import { describe, expect, it, vi } from 'vitest';
import { computeProgressDelta } from '../techProgress';
import type { TechMilestone } from '../techTreeMilestones';
import { createMacroState } from '../../macro/__tests__/helpers/macroTestUtils';

const stubMilestone: TechMilestone = {
    id: 'test_milestone',
    name: 'Test',
    category: 'ai',
    description: '',
    prerequisites: [],
    baseUnlockYear: 2100,
    variance: 1,
    globalProgress: 50,
    effects: []
};

describe('computeProgressDelta', () => {
    it('multiplies progress delta by combined techProgressEventFactors', () => {
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const macroBase = createMacroState({});
            const macroSlow = createMacroState({ techProgressEventFactors: { war: 0.4 } });

            const targetProgress = 60;
            const gameDate = new Date('2030-06-01');

            const deltaBase = computeProgressDelta(stubMilestone, macroBase, targetProgress, gameDate);
            const deltaSlow = computeProgressDelta(stubMilestone, macroSlow, targetProgress, gameDate);

            expect(deltaSlow).toBeCloseTo(deltaBase * 0.4, 10);
        } finally {
            randomSpy.mockRestore();
        }
    });
});
