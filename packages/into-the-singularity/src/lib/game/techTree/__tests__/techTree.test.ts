import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
    applyRDInvestment,
    advanceGlobalTech,
    getMilestoneUnlockStatus,
    getMilestoneProgress,
    calculateTechTreeLayout,
    getMilestone,
    getMilestoneRamifications,
    ramificationLineForEffect,
    TECH_MILESTONES
} from '../techTree';
import { RD_BASE_COST_PER_PERCENT } from '../../constants/gameConstants';
import { minimalCompany, minimalMacro } from '../../ai/__tests__/aiTestHelpers';

function milestoneCatalogClone(): typeof TECH_MILESTONES {
    return structuredClone(TECH_MILESTONES);
}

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

        expect(company.techState.unlockedMilestones).toEqual(['advanced_llms', 'ai_workers_viable']);
    });

    it('throws when milestone id is unknown', () => {
        const company = minimalCompany({ id: 'c' });
        const macro = minimalMacro({});
        expect(() => applyRDInvestment(company, 1e9, 'not_a_real_milestone', macro)).toThrow(/unknown milestone id/);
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
        const catalog = milestoneCatalogClone();
        const milestone = catalog.find(m => m.id === 'fusion_net_gain');
        if (!milestone) throw new Error('fusion_net_gain not found');
        milestone.globalProgress = 0;

        advanceGlobalTech(macro, new Date(2027, 0, 1), catalog);
        const after2027 = milestone.globalProgress;
        expect(after2027).toBeGreaterThan(0);
        expect(after2027).toBeLessThan(100);

        advanceGlobalTech(macro, new Date(2028, 5, 1), catalog);
        expect(milestone.globalProgress).toBeGreaterThan(after2027);
    });

    it('does not double-achieve a milestone', () => {
        const macro = minimalMacro({ achievedMilestones: ['advanced_llms'] });
        macro.effectiveUnlockYears = { ai_workers_viable: 2027 };
        macro.achievedMilestoneDates = { advanced_llms: new Date(2026, 0, 1).toISOString() };
        const catalog = milestoneCatalogClone();
        const m = catalog.find(x => x.id === 'ai_workers_viable');
        if (!m) throw new Error('ai_workers_viable not found');
        m.globalProgress = 100;

        advanceGlobalTech(macro, new Date(2027, 6, 1), catalog);
        const firstCount = macro.achievedMilestones.filter(id => id === 'ai_workers_viable').length;
        advanceGlobalTech(macro, new Date(2027, 6, 2), catalog);
        const secondCount = macro.achievedMilestones.filter(id => id === 'ai_workers_viable').length;
        expect(firstCount).toBe(1);
        expect(secondCount).toBe(1);
    });

    it('does not achieve milestone when minDays prereqs lack achievement dates', () => {
        const macro = minimalMacro({
            achievedMilestones: ['advanced_llms', 'quantum_10_qubits'],
            achievedMilestoneDates: {}
        });
        macro.effectiveUnlockYears = { quantum_100_qubits: 2025 };
        const catalog = milestoneCatalogClone();
        const m = catalog.find(x => x.id === 'quantum_100_qubits');
        if (!m) throw new Error('quantum_100_qubits not found');
        m.globalProgress = 100;

        advanceGlobalTech(macro, new Date(2030, 0, 1), catalog);
        expect(macro.achievedMilestones).not.toContain('quantum_100_qubits');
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
        const catalog = milestoneCatalogClone();
        const clone = catalog.find(m => m.id === 'ai_workers_viable')!;
        clone.globalProgress = 60;
        expect(getMilestoneProgress(clone, company, macro)).toBe(60);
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
        const rootIds = new Set(TECH_MILESTONES.filter(m => m.prerequisites.length === 0).map(m => m.id));
        for (const node of nodes) {
            if (rootIds.has(node.milestone.id)) {
                expect(node.level).toBe(0);
            }
        }
    });

    it('child dependency has greater level than advanced_llms along AI chain', () => {
        const nodes = calculateTechTreeLayout(TECH_MILESTONES);
        const byId = new Map(nodes.map(n => [n.milestone.id, n]));
        const root = byId.get('advanced_llms');
        const child = byId.get('ai_workers_viable');
        expect(root && child).toBeTruthy();
        expect(child!.level).toBeGreaterThan(root!.level);
    });
});

describe('getMilestoneRamifications and ramificationLineForEffect', () => {
    it('formats mixed effects for AGI milestone', () => {
        const agi = getMilestone('agi');
        expect(agi).toBeDefined();
        const text = getMilestoneRamifications(agi!);
        expect(text).toContain('Unlocks:');
        expect(text).toContain('Expands addressable market:');
        expect(text).toContain('Shifts macro:');
    });

    it('returns null for empty effect branches', () => {
        expect(ramificationLineForEffect({ type: 'unlock_capability' })).toBeNull();
    });
});
