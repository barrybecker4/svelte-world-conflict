import { describe, expect, it } from 'vitest';
import { validateTechMilestones } from '../techTreeMilestoneGraph';
import type { TechMilestone } from '../techTreeMilestonesTypes';
import { TECH_MILESTONES } from '../techTreeMilestonesData';

describe('validateTechMilestones', () => {
    it('accepts the production catalog', () => {
        expect(() => validateTechMilestones(TECH_MILESTONES)).not.toThrow();
    });

    it('rejects duplicate ids', () => {
        const dup: TechMilestone[] = [
            {
                id: 'x',
                name: 'A',
                category: 'ai',
                description: '',
                prerequisites: [],
                difficulty: 30,
                displayOrder: 0,
                licenseTier: 2,
                globalProgress: 0,
                effects: []
            },
            {
                id: 'x',
                name: 'B',
                category: 'ai',
                description: '',
                prerequisites: [],
                difficulty: 30,
                displayOrder: 1,
                licenseTier: 2,
                globalProgress: 0,
                effects: []
            }
        ];
        expect(() => validateTechMilestones(dup)).toThrow(/Duplicate tech milestone id/);
    });

    it('rejects unknown prerequisite', () => {
        const bad: TechMilestone[] = [
            {
                id: 'only',
                name: 'Only',
                category: 'space',
                description: '',
                prerequisites: ['missing_prereq'],
                difficulty: 30,
                displayOrder: 0,
                licenseTier: 2,
                globalProgress: 0,
                effects: []
            }
        ];
        expect(() => validateTechMilestones(bad)).toThrow(/unknown prerequisite/);
    });

    it('rejects invalid industry target', () => {
        const bad: TechMilestone[] = [
            {
                id: 'm1',
                name: 'M1',
                category: 'ai',
                description: '',
                prerequisites: [],
                difficulty: 30,
                displayOrder: 0,
                licenseTier: 2,
                globalProgress: 0,
                effects: [{ type: 'tam_multiply', target: 'not_an_industry', factor: 2 }]
            }
        ];
        expect(() => validateTechMilestones(bad)).toThrow(/invalid industry target/);
    });

    it('rejects disallowed macroField', () => {
        const bad: TechMilestone[] = [
            {
                id: 'm1',
                name: 'M1',
                category: 'ai',
                description: '',
                prerequisites: [],
                difficulty: 30,
                displayOrder: 0,
                licenseTier: 2,
                globalProgress: 0,
                effects: [{ type: 'macro_change', macroField: 'gdpGrowthRate', macroValue: 1 }]
            }
        ];
        expect(() => validateTechMilestones(bad)).toThrow(/disallowed macroField/);
    });
});
