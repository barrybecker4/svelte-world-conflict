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
import { computeMilestoneProgressDelta } from '../techProgress';
import { addDays } from '../../utils/dateUtils';
import type { TechMilestone } from '../techTreeMilestonesTypes';
import { achievedMilestoneDateInvariantViolations } from '../techMilestoneCatalogSync';
import { applyPolicyDecisionEffects } from '../../policy/policyEffects';
import { POLICY_QUESTIONS } from '../../policy/policyQuestionsData';
import type { PolicyEffectDescriptor, PolicyQuestion } from '../../types/policy';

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

    it('increases global progress over successive days when prerequisites are met', () => {
        const macro = minimalMacro({
            achievedMilestones: ['advanced_llms', 'ai_workers_viable'],
            achievedMilestoneDates: {
                advanced_llms: new Date(2025, 0, 1).toISOString(),
                ai_workers_viable: new Date(2026, 0, 1).toISOString()
            }
        });
        const catalog = milestoneCatalogClone();
        const milestone = catalog.find(m => m.id === 'quantum_10_qubits');
        if (!milestone) throw new Error('quantum_10_qubits not found');
        milestone.globalProgress = 0;

        for (let day = 1; day <= 5; day++) {
            advanceGlobalTech(macro, new Date(2027, 0, day), catalog);
        }
        expect(milestone.globalProgress).toBeGreaterThan(0);
        expect(milestone.globalProgress).toBeLessThan(100);
    });

    it('records achievedMilestoneDates for every id in achievedMilestones after global unlocks', () => {
        vi.stubGlobal('Math.random', () => 0.5);
        const macro = minimalMacro({
            achievedMilestones: ['advanced_llms'],
            achievedMilestoneDates: { advanced_llms: new Date(2025, 0, 1).toISOString() }
        });
        const catalog = milestoneCatalogClone();
        advanceGlobalTech(macro, new Date(2030, 5, 1), catalog, 500);
        expect(achievedMilestoneDateInvariantViolations(macro)).toEqual([]);
        vi.unstubAllGlobals();
    });

    it('does not double-achieve a milestone', () => {
        const macro = minimalMacro({ achievedMilestones: ['advanced_llms'] });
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

    it(
        'anti-tech policy path substantially delays singularity (unlikely before 2040)',
        { timeout: 60_000 },
        () => {
            const macro = minimalMacro({
                achievedMilestones: ['advanced_llms'],
                achievedMilestoneDates: { advanced_llms: new Date(2026, 0, 1).toISOString() },
                techProgressMultiplier: {
                    ai: 1,
                    robotics: 1,
                    energy: 1,
                    materials: 1,
                    biotech: 1,
                    neurotech: 1,
                    quantum: 1,
                    space: 1
                }
            });
            const catalog = milestoneCatalogClone();

            const antiTechScore = (effects: PolicyEffectDescriptor[]): number => {
                return effects.reduce((sum, e) => {
                    const v = e.value;
                    if (e.macroField.startsWith('techProgressMultiplier_')) {
                        if (e.type === 'macro_delta') return sum + Math.max(0, -v) * 2 - Math.max(0, v);
                        if (e.type === 'macro_absolute') return sum + Math.max(0, 1 - v) * 1.5;
                    }
                    if (e.macroField === 'aiProductivityGain' && e.type === 'macro_delta') return sum + Math.max(0, -v) * 2;
                    if (e.macroField === 'gdpGrowthRate' && e.type === 'macro_delta') return sum + Math.max(0, -v) * 1.2;
                    if (e.macroField === 'energyCostMultiplier' && e.type === 'macro_delta') return sum + Math.max(0, v) * 1.5;
                    if (e.macroField === 'politicalStability' && e.type === 'macro_delta') return sum + Math.max(0, -v) * 0.8;
                    if (e.macroField === 'fearIndex' && e.type === 'macro_delta') return sum + Math.max(0, v) * 0.8;
                    return sum;
                }, 0);
            };

            const chosen = new Map<string, 'yes' | 'no'>();
            const canResolve = (q: PolicyQuestion): boolean =>
                q.requirements.every(req => chosen.get(req.decisionId) === req.value);

            let progress = true;
            while (progress) {
                progress = false;
                for (const q of POLICY_QUESTIONS) {
                    if (chosen.has(q.id)) continue;
                    if (!canResolve(q)) continue;
                    const yesScore = antiTechScore(q.effectsYes);
                    const noScore = antiTechScore(q.effectsNo);
                    const outcome: 'yes' | 'no' = yesScore >= noScore ? 'yes' : 'no';
                    applyPolicyDecisionEffects(macro, q, outcome);
                    chosen.set(q.id, outcome);
                    progress = true;
                }
            }

            let d = new Date(2026, 0, 1);
            const daysTo2040 = 14 * 365;
            for (let t = 0; t < daysTo2040; t++) {
                advanceGlobalTech(macro, d, catalog, t);
                d = new Date(d.getTime() + 86_400_000);
            }

            expect(macro.achievedMilestones).not.toContain('singularity');
        }
    );

    it(
        'anti-tech policy path is materially slower than neutral policy baseline by late 2030s',
        { timeout: 60_000 },
        () => {
            const runTo2038 = (withAntiTechPolicies: boolean): number => {
                const macro = minimalMacro({
                    achievedMilestones: ['advanced_llms'],
                    achievedMilestoneDates: { advanced_llms: new Date(2026, 0, 1).toISOString() },
                    techProgressMultiplier: {
                        ai: 1,
                        robotics: 1,
                        energy: 1,
                        materials: 1,
                        biotech: 1,
                        neurotech: 1,
                        quantum: 1,
                        space: 1
                    }
                });
                const catalog = milestoneCatalogClone();

                if (withAntiTechPolicies) {
                    const antiTechScore = (effects: PolicyEffectDescriptor[]): number => {
                        return effects.reduce((sum, e) => {
                            const v = e.value;
                            if (e.macroField.startsWith('techProgressMultiplier_')) {
                                if (e.type === 'macro_delta') return sum + Math.max(0, -v) * 2 - Math.max(0, v);
                                if (e.type === 'macro_absolute') return sum + Math.max(0, 1 - v) * 1.5;
                            }
                            if (e.macroField === 'aiProductivityGain' && e.type === 'macro_delta') return sum + Math.max(0, -v) * 2;
                            if (e.macroField === 'gdpGrowthRate' && e.type === 'macro_delta') return sum + Math.max(0, -v) * 1.2;
                            if (e.macroField === 'energyCostMultiplier' && e.type === 'macro_delta') return sum + Math.max(0, v) * 1.5;
                            if (e.macroField === 'politicalStability' && e.type === 'macro_delta') return sum + Math.max(0, -v) * 0.8;
                            if (e.macroField === 'fearIndex' && e.type === 'macro_delta') return sum + Math.max(0, v) * 0.8;
                            return sum;
                        }, 0);
                    };
                    const chosen = new Map<string, 'yes' | 'no'>();
                    const canResolve = (q: PolicyQuestion): boolean =>
                        q.requirements.every(req => chosen.get(req.decisionId) === req.value);
                    let progress = true;
                    while (progress) {
                        progress = false;
                        for (const q of POLICY_QUESTIONS) {
                            if (chosen.has(q.id) || !canResolve(q)) continue;
                            const outcome: 'yes' | 'no' =
                                antiTechScore(q.effectsYes) >= antiTechScore(q.effectsNo) ? 'yes' : 'no';
                            applyPolicyDecisionEffects(macro, q, outcome);
                            chosen.set(q.id, outcome);
                            progress = true;
                        }
                    }
                }

                let d = new Date(2026, 0, 1);
                const daysTo2038 = 12 * 365;
                for (let t = 0; t < daysTo2038; t++) {
                    advanceGlobalTech(macro, d, catalog, t);
                    d = new Date(d.getTime() + 86_400_000);
                }
                return macro.achievedMilestones.length;
            };

            const neutralCount = runTo2038(false);
            const antiTechCount = runTo2038(true);
            expect(antiTechCount).toBeLessThan(neutralCount);
        }
    );

    it('does not achieve milestone when minDays prereqs lack achievement dates', () => {
        const macro = minimalMacro({
            achievedMilestones: ['advanced_llms', 'quantum_10_qubits'],
            achievedMilestoneDates: {}
        });
        const catalog = milestoneCatalogClone();
        const m = catalog.find(x => x.id === 'quantum_100_qubits');
        if (!m) throw new Error('quantum_100_qubits not found');
        m.globalProgress = 100;

        advanceGlobalTech(macro, new Date(2030, 0, 1), catalog);
        expect(macro.achievedMilestones).not.toContain('quantum_100_qubits');
    });

    it('does not increase global progress before simulation index reaches globalProgressEarliestSimulationDay', () => {
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const macro = minimalMacro({
                achievedMilestones: ['advanced_llms', 'ai_workers_viable'],
                achievedMilestoneDates: {
                    advanced_llms: new Date(2025, 0, 1).toISOString(),
                    ai_workers_viable: new Date(2026, 0, 1).toISOString()
                }
            });
            const catalog = milestoneCatalogClone();
            const m = catalog.find(x => x.id === 'quantum_10_qubits');
            if (!m) throw new Error('quantum_10_qubits not found');
            m.globalProgress = 0;
            m.globalProgressEarliestSimulationDay = 4;
            const gameDate = new Date(2031, 3, 1);

            expect(computeMilestoneProgressDelta(m, macro, gameDate, 0)).toBe(0);
            expect(computeMilestoneProgressDelta(m, macro, gameDate, 3)).toBe(0);
            expect(computeMilestoneProgressDelta(m, macro, gameDate, 4)).toBeGreaterThan(0);

            advanceGlobalTech(macro, gameDate, catalog, 0);
            expect(m.globalProgress).toBe(0);
            advanceGlobalTech(macro, gameDate, catalog, 3);
            expect(m.globalProgress).toBe(0);
            advanceGlobalTech(macro, gameDate, catalog, 4);
            expect(m.globalProgress).toBeGreaterThan(0);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('does not achieve at 100% until simulation index reaches globalProgressEarliestSimulationDay', () => {
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const macro = minimalMacro({
                achievedMilestones: ['advanced_llms', 'ai_workers_viable'],
                achievedMilestoneDates: {
                    advanced_llms: new Date(2025, 0, 1).toISOString(),
                    ai_workers_viable: new Date(2026, 0, 1).toISOString()
                }
            });
            const catalog = milestoneCatalogClone();
            const m = catalog.find(x => x.id === 'quantum_10_qubits');
            if (!m) throw new Error('quantum_10_qubits not found');
            m.globalProgress = 100;
            m.globalProgressEarliestSimulationDay = 7;
            const gameDate = new Date(2031, 3, 1);

            advanceGlobalTech(macro, gameDate, catalog, 5);
            expect(macro.achievedMilestones).not.toContain('quantum_10_qubits');
            advanceGlobalTech(macro, gameDate, catalog, 7);
            expect(macro.achievedMilestones).toContain('quantum_10_qubits');
        } finally {
            randomSpy.mockRestore();
        }
    });

    it(
        'achieves several global milestones over a long horizon (regression: progression not stuck; catalog matches macro for advanced_llms)',
        { timeout: 60_000 },
        () => {
            vi.stubGlobal('Math.random', () => 0.5);
            const macro = minimalMacro({
                achievedMilestones: ['advanced_llms', 'ai_workers_viable'],
                achievedMilestoneDates: {
                    advanced_llms: new Date(2025, 0, 1).toISOString(),
                    ai_workers_viable: new Date(2025, 0, 15).toISOString()
                },
                techProgressMultiplier: {
                    ai: 25,
                    robotics: 25,
                    energy: 25,
                    materials: 25,
                    biotech: 25,
                    neurotech: 25,
                    quantum: 25,
                    space: 25
                }
            });
            const catalog = milestoneCatalogClone();
            let d = new Date(2026, 0, 1);
            const days = 280_000;
            for (let t = 0; t < days; t++) {
                advanceGlobalTech(macro, d, catalog, t);
                d = new Date(d.getTime() + 86_400_000);
            }
            expect(macro.achievedMilestones.length).toBeGreaterThanOrEqual(6);
            expect(macro.achievedMilestones).toContain('quantum_10_qubits');
        }
    );

    it('fusion_net_gain and fusion_commercial_magnets match energy/materials catalog edges', () => {
        const fusion = getMilestone('fusion_net_gain');
        expect(fusion?.prerequisites).toEqual(['ai_workers_viable']);
        const magnets = getMilestone('fusion_commercial_magnets');
        expect(magnets?.prerequisites.sort()).toEqual(['graphene_industrial'].sort());
    });

    it('defers a second ready milestone when min-days-after-prereq is not satisfied (fusion 5% after fusion net gain)', () => {
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const macro = minimalMacro({
                achievedMilestones: ['advanced_llms', 'ai_workers_viable', 'fusion_commercial_magnets'],
                achievedMilestoneDates: {
                    advanced_llms: new Date(2026, 0, 1).toISOString(),
                    ai_workers_viable: new Date(2026, 2, 1).toISOString(),
                    fusion_commercial_magnets: new Date(2026, 5, 1).toISOString()
                }
            });
            const catalog = milestoneCatalogClone();
            const fusion = catalog.find(m => m.id === 'fusion_net_gain');
            const fusion5 = catalog.find(m => m.id === 'fusion_1_percent');
            if (!fusion || !fusion5) throw new Error('expected milestones');
            fusion.globalProgress = 100;
            fusion5.globalProgress = 100;
            const day1 = new Date(2027, 6, 1);
            advanceGlobalTech(macro, day1, catalog, 500);
            expect(macro.achievedMilestones).toContain('fusion_net_gain');
            expect(macro.achievedMilestones).not.toContain('fusion_1_percent');
            // fusion_1_percent requires minDaysAfterPrereq 325 from the latest of fusion_net_gain / fusion_commercial_magnets.
            const day2 = addDays(day1, 330);
            advanceGlobalTech(macro, day2, catalog, 501);
            expect(macro.achievedMilestones).toContain('fusion_1_percent');
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('caps global milestone unlocks per day so ready milestones spread across successive days when budget is 1', () => {
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const macro = minimalMacro({
                achievedMilestones: ['advanced_llms'],
                achievedMilestoneDates: { advanced_llms: new Date(2026, 0, 1).toISOString() }
            });
            const base = (id: string): TechMilestone => ({
                id,
                name: id,
                category: 'ai',
                description: '',
                prerequisites: ['advanced_llms'],
                difficulty: 1,
                displayOrder: 0,
                licenseTier: 1,
                globalProgress: 100,
                effects: []
            });
            const catalog = [base('budget_test_a'), base('budget_test_b'), base('budget_test_c')];
            const day = new Date(2027, 6, 1);
            advanceGlobalTech(macro, day, catalog, 500);
            expect(macro.achievedMilestones.filter(id => id.startsWith('budget_test_'))).toEqual(['budget_test_a']);
            const day2 = addDays(day, 1);
            advanceGlobalTech(macro, day2, catalog, 501);
            expect(macro.achievedMilestones.filter(id => id.startsWith('budget_test_'))).toEqual(['budget_test_a']);
            const dayB = addDays(day, 95);
            advanceGlobalTech(macro, dayB, catalog, 560);
            expect(macro.achievedMilestones.filter(id => id.startsWith('budget_test_'))).toEqual([
                'budget_test_a',
                'budget_test_b'
            ]);
            const dayC = addDays(dayB, 95);
            advanceGlobalTech(macro, dayC, catalog, 620);
            expect(macro.achievedMilestones).toContain('budget_test_c');
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('allows at most one major global unlock per calendar month (extra unlock budget does not bypass)', () => {
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const pad = Array.from({ length: 36 }, (_, i) => `budget_pad_${i}`);
            const macro = minimalMacro({
                achievedMilestones: ['advanced_llms', ...pad],
                achievedMilestoneDates: { advanced_llms: new Date(2026, 0, 1).toISOString() }
            });
            const base = (id: string): TechMilestone => ({
                id,
                name: id,
                category: 'ai',
                description: '',
                prerequisites: ['advanced_llms'],
                difficulty: 10,
                displayOrder: 0,
                licenseTier: 1,
                globalProgress: 100,
                effects: []
            });
            const catalog = [base('budget_multi_a'), base('budget_multi_b'), base('budget_multi_c')];
            advanceGlobalTech(macro, new Date(2027, 6, 1), catalog, 500);
            expect(macro.achievedMilestones.filter(id => id.startsWith('budget_multi_'))).toEqual([
                'budget_multi_a'
            ]);
            advanceGlobalTech(macro, new Date(2027, 7, 1), catalog, 560);
            expect(macro.achievedMilestones.filter(id => id.startsWith('budget_multi_'))).toEqual([
                'budget_multi_a',
                'budget_multi_b'
            ]);
            advanceGlobalTech(macro, new Date(2027, 8, 1), catalog, 620);
            expect(macro.achievedMilestones.filter(id => id.startsWith('budget_multi_'))).toEqual([
                'budget_multi_a',
                'budget_multi_b',
                'budget_multi_c'
            ]);
        } finally {
            randomSpy.mockRestore();
        }
    });

    it('applies lagging-frontier bonus to the eligible milestone with lowest global progress', () => {
        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        try {
            const macro = minimalMacro({
                achievedMilestones: ['advanced_llms'],
                achievedMilestoneDates: { advanced_llms: new Date(2026, 0, 1).toISOString() }
            });
            const mk = (id: string, progress: number): TechMilestone => ({
                id,
                name: id,
                category: 'ai',
                description: '',
                prerequisites: ['advanced_llms'],
                difficulty: 100_000,
                displayOrder: 0,
                licenseTier: 1,
                globalProgress: progress,
                effects: []
            });
            const catalog = [mk('frontier_a', 40), mk('frontier_b', 5)];
            advanceGlobalTech(macro, new Date(2027, 6, 1), catalog, 500);
            const a = catalog.find(m => m.id === 'frontier_a')!;
            const b = catalog.find(m => m.id === 'frontier_b')!;
            expect(b.globalProgress - 5).toBeGreaterThan(a.globalProgress - 40);
            expect(b.globalProgress).toBeGreaterThanOrEqual(5.003);
        } finally {
            vi.restoreAllMocks();
        }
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
        const milestone = { ...getMilestone('ai_workers_viable')!, globalProgress: 0 };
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
