import { describe, expect, it } from 'vitest';
import { diagnoseGlobalTechMilestone, diagnoseGlobalTechFrontier } from '../techProgressDiagnostics';
import type { TechMilestone } from '../techTreeMilestonesTypes';
import { minimalMacro } from '../../ai/__tests__/aiTestHelpers';

describe('techProgressDiagnostics', () => {
    const moonLanding = (overrides: Partial<TechMilestone> = {}): TechMilestone => ({
        id: 'moon_landing',
        name: 'Moon',
        category: 'space',
        description: '',
        prerequisites: ['advanced_llms'],
        minDaysAfterPrereq: 200,
        difficulty: 10,
        displayOrder: 0,
        licenseTier: 2,
        globalProgress: 0,
        effects: [],
        ...overrides
    });

    it('reports min-days blocker when prerequisite is too recent', () => {
        const macro = minimalMacro({
            achievedMilestones: ['advanced_llms'],
            achievedMilestoneDates: { advanced_llms: new Date('2028-12-01T00:00:00.000Z').toISOString() }
        });
        const m = moonLanding({ globalProgress: 100 });
        const d = diagnoseGlobalTechMilestone(m, macro, new Date(2029, 0, 1), 50);
        expect(d.canAdvanceThisTick).toBe(false);
        expect(d.blockers.some(b => b.includes('minDaysAfterPrereq'))).toBe(true);
    });

    it('reports missing prerequisite ids when frontier is blocked on another branch', () => {
        const macro = minimalMacro({ achievedMilestones: ['mars_landing', 'fusion_net_gain'] });
        const colony: TechMilestone = {
            id: 'mars_colony',
            name: 'Colony',
            category: 'space',
            description: '',
            prerequisites: ['mars_landing', 'fusion_net_gain', 'humanoid_1_per_1000'],
            difficulty: 10,
            displayOrder: 0,
            licenseTier: 2,
            globalProgress: 0,
            effects: []
        };
        const d = diagnoseGlobalTechMilestone(colony, macro, new Date(2029, 0, 1), 5000);
        expect(d.prerequisitesMet).toBe(false);
        expect(d.missingPrerequisites).toContain('humanoid_1_per_1000');
    });

    it('diagnoseGlobalTechFrontier only lists prereq-met non-achieved milestones', () => {
        const macro = minimalMacro({
            achievedMilestones: ['advanced_llms'],
            achievedMilestoneDates: { advanced_llms: new Date('2028-01-01T00:00:00.000Z').toISOString() }
        });
        const catalog: TechMilestone[] = [moonLanding()];
        const rows = diagnoseGlobalTechFrontier(macro, catalog, new Date(2029, 0, 1), 5000);
        expect(rows).toHaveLength(1);
        expect(rows[0]!.canAdvanceThisTick).toBe(true);
    });
});
