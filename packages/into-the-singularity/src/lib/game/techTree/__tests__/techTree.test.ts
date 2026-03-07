import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
    applyRDInvestment,
    advanceGlobalTech,
    getMilestoneUnlockStatus,
    getMilestoneProgress,
    calculateTechTreeLayout,
    getMilestone,
    TECH_MILESTONES
} from '../techTree';
import { RD_BASE_COST_PER_PERCENT } from '../../constants/gameConstants';
import { minimalCompany, minimalMacro } from '../../ai/__tests__/aiTestHelpers';

describe('applyRDInvestment', () => {
    it('does not add duplicate milestone unlocks after completion', () => {
        const company = minimalCompany({
            id: 'researcher',
            techState: {
                ...minimalCompany({ id: 'template' }).techState,
                unlockedMilestones: ['advanced_llms'],
                milestoneProgress: new Map()
            } as any
        });
        const macro = minimalMacro({
            achievedMilestones: ['advanced_llms']
        });
        const rdSpendForFullUnlock = RD_BASE_COST_PER_PERCENT * 100;

        applyRDInvestment(company, rdSpendForFullUnlock, 'ai_workers_viable', macro);
        applyRDInvestment(company, rdSpendForFullUnlock, 'ai_workers_viable', macro);

        expect(company.techState.unlockedMilestones).toEqual([
            'advanced_llms',
            'ai_workers_viable'
        ]);
    });
});

describe('advanceGlobalTech', () => {
    beforeEach(() => {
        vi.stubGlobal('Math.random', () => 0.5);
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('ramps global progress toward 100 as game year approaches effective unlock year', () => {
        const macro = minimalMacro({ achievedMilestones: [] });
        macro.effectiveUnlockYears = { fusion_net_gain: 2028 };
        const milestone = TECH_MILESTONES.find(m => m.id === 'fusion_net_gain');
        if (!milestone) throw new Error('fusion_net_gain not found');
        milestone.globalProgress = 0;

        advanceGlobalTech(macro, new Date(2027, 0, 1));
        const after2027 = milestone.globalProgress;
        expect(after2027).toBeGreaterThan(0);
        expect(after2027).toBeLessThan(100);

        advanceGlobalTech(macro, new Date(2028, 5, 1));
        expect(milestone.globalProgress).toBeGreaterThan(after2027);

        milestone.globalProgress = 0;
    });

    it('does not double-achieve a milestone', () => {
        const macro = minimalMacro({ achievedMilestones: ['advanced_llms'] });
        macro.effectiveUnlockYears = { ai_workers_viable: 2027 };
        macro.achievedMilestoneDates = { advanced_llms: new Date(2026, 0, 1).toISOString() };
        const m = TECH_MILESTONES.find(x => x.id === 'ai_workers_viable');
        if (!m) throw new Error('ai_workers_viable not found');
        m.globalProgress = 100;

        advanceGlobalTech(macro, new Date(2027, 6, 1));
        const firstCount = macro.achievedMilestones.filter(id => id === 'ai_workers_viable').length;
        advanceGlobalTech(macro, new Date(2027, 6, 2));
        const secondCount = macro.achievedMilestones.filter(id => id === 'ai_workers_viable').length;
        expect(firstCount).toBe(1);
        expect(secondCount).toBe(1);

        m.globalProgress = 0;
    });
});

describe('getMilestoneUnlockStatus', () => {
    it('returns unlocked when company or global has unlocked', () => {
        const company = minimalCompany({
            id: 'c1',
            techState: {
                ...minimalCompany({ id: 't' }).techState,
                unlockedMilestones: ['advanced_llms']
            } as any
        });
        const macro = minimalMacro({ achievedMilestones: [] });
        const milestone = getMilestone('advanced_llms')!;
        expect(getMilestoneUnlockStatus(milestone, company, macro)).toBe('unlocked');
    });

    it('returns locked when prerequisites not met', () => {
        const company = minimalCompany({
            id: 'c1',
            techState: {
                ...minimalCompany({ id: 't' }).techState,
                unlockedMilestones: [],
                milestoneProgress: new Map()
            } as any
        });
        const macro = minimalMacro({ achievedMilestones: [] });
        const milestone = getMilestone('agi')!;
        expect(getMilestoneUnlockStatus(milestone, company, macro)).toBe('locked');
    });

    it('returns available when prerequisites met and no progress', () => {
        const company = minimalCompany({
            id: 'c1',
            techState: {
                ...minimalCompany({ id: 't' }).techState,
                unlockedMilestones: ['advanced_llms'],
                milestoneProgress: new Map()
            } as any
        });
        const macro = minimalMacro({ achievedMilestones: ['advanced_llms'] });
        const milestone = getMilestone('ai_workers_viable')!;
        expect(getMilestoneUnlockStatus(milestone, company, macro)).toBe('available');
    });

    it('returns in_progress when company or global has progress', () => {
        const company = minimalCompany({
            id: 'c1',
            techState: {
                ...minimalCompany({ id: 't' }).techState,
                unlockedMilestones: ['advanced_llms'],
                milestoneProgress: new Map([['ai_workers_viable', 50]])
            } as any
        });
        const macro = minimalMacro({ achievedMilestones: ['advanced_llms'] });
        const milestone = getMilestone('ai_workers_viable')!;
        expect(getMilestoneUnlockStatus(milestone, company, macro)).toBe('in_progress');
    });
});

describe('getMilestoneProgress', () => {
    it('returns 100 when company or global unlocked', () => {
        const company = minimalCompany({
            id: 'c1',
            techState: {
                ...minimalCompany({ id: 't' }).techState,
                unlockedMilestones: ['advanced_llms']
            } as any
        });
        const macro = minimalMacro({ achievedMilestones: [] });
        const milestone = getMilestone('advanced_llms')!;
        expect(getMilestoneProgress(milestone, company, macro)).toBe(100);
    });

    it('returns max of company and global progress when neither unlocked', () => {
        const company = minimalCompany({
            id: 'c1',
            techState: {
                ...minimalCompany({ id: 't' }).techState,
                unlockedMilestones: ['advanced_llms'],
                milestoneProgress: new Map([['ai_workers_viable', 30]])
            } as any
        });
        const macro = minimalMacro({ achievedMilestones: ['advanced_llms'] });
        const milestone = getMilestone('ai_workers_viable')!;
        const before = milestone.globalProgress;
        milestone.globalProgress = 60;
        expect(getMilestoneProgress(milestone, company, macro)).toBe(60);
        milestone.globalProgress = before;
    });
});

describe('calculateTechTreeLayout', () => {
    it('returns one node per milestone with level and coordinates', () => {
        const nodes = calculateTechTreeLayout(TECH_MILESTONES);
        expect(nodes.length).toBe(TECH_MILESTONES.length);
        for (const node of nodes) {
            expect(node).toHaveProperty('milestone');
            expect(node).toHaveProperty('x');
            expect(node).toHaveProperty('y');
            expect(node).toHaveProperty('level');
            expect(typeof node.level).toBe('number');
            expect(node.level).toBeGreaterThanOrEqual(0);
        }
    });

    it('assigns level 0 to root milestones (no prerequisites)', () => {
        const nodes = calculateTechTreeLayout(TECH_MILESTONES);
        const rootIds = new Set(
            TECH_MILESTONES.filter(m => m.prerequisites.length === 0).map(m => m.id)
        );
        for (const node of nodes) {
            if (rootIds.has(node.milestone.id)) {
                expect(node.level).toBe(0);
            }
        }
    });
});
