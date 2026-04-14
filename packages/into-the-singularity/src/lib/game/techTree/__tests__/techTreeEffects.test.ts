import { describe, expect, it } from 'vitest';
import { addDays } from '../../utils/dateUtils';
import { minimalMacro } from '../../ai/__tests__/aiTestHelpers';
import { applyMacroChange, applyTamCollapse, applyTamMultiply, applyTechMilestoneEffects } from '../techTreeEffects';
import type { TechMilestone } from '../techTreeMilestonesTypes';

describe('applyTechMilestoneEffects', () => {
    it('stacks tam_multiply on the same industry', () => {
        const macro = minimalMacro({});
        const milestone: TechMilestone = {
            id: 't',
            name: 'T',
            category: 'ai',
            description: '',
            prerequisites: [],
            difficulty: 30,
            displayOrder: 0,
            licenseTier: 2,
            globalProgress: 0,
            effects: [
                { type: 'tam_multiply', target: 'ai_ml', factor: 2 },
                { type: 'tam_multiply', target: 'ai_ml', factor: 3 }
            ]
        };
        applyTechMilestoneEffects(macro, milestone, new Date('2030-06-01'));
        expect(macro.industryTAMModifiers?.ai_ml).toBeCloseTo(6);
    });

    it('sets tam_collapse target to 0.01', () => {
        const macro = minimalMacro({ industryTAMModifiers: { energy: 2 } });
        const milestone: TechMilestone = {
            id: 't',
            name: 'T',
            category: 'energy',
            description: '',
            prerequisites: [],
            difficulty: 30,
            displayOrder: 0,
            licenseTier: 2,
            globalProgress: 0,
            effects: [{ type: 'tam_collapse', target: 'energy' }]
        };
        applyTechMilestoneEffects(macro, milestone, new Date('2030-06-01'));
        expect(macro.industryTAMModifiers?.energy).toBe(0.01);
    });

    it('schedules singularity event for macro_change singularityReached', () => {
        const macro = minimalMacro({});
        const gameDate = new Date('2040-03-15');
        const milestone: TechMilestone = {
            id: 's',
            name: 'S',
            category: 'ai',
            description: '',
            prerequisites: [],
            difficulty: 80,
            displayOrder: 0,
            licenseTier: 3,
            globalProgress: 0,
            effects: [{ type: 'macro_change', macroField: 'singularityReached', macroValue: 1 }]
        };
        applyTechMilestoneEffects(macro, milestone, gameDate);
        expect(macro.singularityEventScheduledFor?.getTime()).toBe(addDays(gameDate, 7).getTime());
    });
});

describe('applyMacroChange', () => {
    it('ignores unknown macroField values', () => {
        const macro = minimalMacro({ marketSentiment: 0.5 });
        applyMacroChange(macro, { macroField: 'gdpGrowthRate', macroValue: 9 }, new Date());
        expect(macro.marketSentiment).toBe(0.5);
    });
});

describe('applyTamMultiply', () => {
    it('ignores invalid industry keys', () => {
        const macro = minimalMacro({});
        applyTamMultiply(macro, { target: 'invalid_industry', factor: 9 });
        expect(macro.industryTAMModifiers).toBeUndefined();
    });
});
