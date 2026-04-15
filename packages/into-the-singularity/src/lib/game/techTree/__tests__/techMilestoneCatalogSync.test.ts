import { describe, it, expect, afterEach } from 'vitest';
import { TECH_MILESTONES, TECH_MILESTONE_DATA_FILE_GLOBAL_PROGRESS } from '../techTreeMilestonesData';
import {
    achievedMilestoneDateInvariantViolations,
    applySavedGlobalProgressToTechCatalog,
    backfillAchievedMilestoneDates,
    recordGlobalMilestoneAchievement,
    resetLiveTechMilestoneCatalogToBaseline
} from '../techMilestoneCatalogSync';
import type { MacroState } from '../../types';
import type { TechMilestone } from '../techTreeMilestonesTypes';

describe('techMilestoneCatalogSync', () => {
    const quantum = TECH_MILESTONES.find(m => m.id === 'quantum_10_qubits');
    let savedProgress: number;

    afterEach(() => {
        if (quantum) quantum.globalProgress = savedProgress;
    });

    it('applySavedGlobalProgressToTechCatalog copies globalProgress from saved snapshot by id', () => {
        if (!quantum) throw new Error('quantum_10_qubits');
        savedProgress = quantum.globalProgress;
        quantum.globalProgress = 0;
        applySavedGlobalProgressToTechCatalog([{ id: 'quantum_10_qubits', globalProgress: 42.5 }] as TechMilestone[]);
        expect(quantum.globalProgress).toBe(42.5);
    });

    it('resetLiveTechMilestoneCatalogToBaseline restores data-file globalProgress (e.g. graphene_industrial)', () => {
        const expected = TECH_MILESTONE_DATA_FILE_GLOBAL_PROGRESS['graphene_industrial'];
        expect(expected).toBeGreaterThan(0);
        const graphene = TECH_MILESTONES.find(m => m.id === 'graphene_industrial');
        if (!graphene) throw new Error('graphene_industrial');
        graphene.globalProgress = 0;
        resetLiveTechMilestoneCatalogToBaseline();
        expect(graphene.globalProgress).toBe(expected);
    });

    it('backfillAchievedMilestoneDates fills missing keys using fallback date', () => {
        const start = new Date('2026-01-15T00:00:00.000Z');
        const macro = {
            achievedMilestones: ['advanced_llms', 'ai_workers_viable'],
            achievedMilestoneDates: { advanced_llms: '2026-02-01T00:00:00.000Z' }
        } as unknown as MacroState;
        backfillAchievedMilestoneDates(macro, start);
        expect(macro.achievedMilestoneDates?.['ai_workers_viable']).toBe(start.toISOString());
        expect(macro.achievedMilestoneDates?.['advanced_llms']).toBe('2026-02-01T00:00:00.000Z');
    });

    it('backfillAchievedMilestoneDates replaces invalid ISO strings so min-days gating does not deadlock', () => {
        const start = new Date('2026-01-15T00:00:00.000Z');
        const macro = {
            achievedMilestones: ['fusion_1_percent'],
            achievedMilestoneDates: { fusion_1_percent: '' }
        } as unknown as MacroState;
        backfillAchievedMilestoneDates(macro, start);
        expect(macro.achievedMilestoneDates?.['fusion_1_percent']).toBe(start.toISOString());
    });

    it('recordGlobalMilestoneAchievement keeps achievedMilestones and achievedMilestoneDates in sync', () => {
        const macro = { achievedMilestones: [] as string[], achievedMilestoneDates: {} } as unknown as MacroState;
        const d = new Date('2031-03-01T00:00:00.000Z');
        recordGlobalMilestoneAchievement(macro, 'fusion_net_gain', d);
        expect(macro.achievedMilestones).toContain('fusion_net_gain');
        expect(macro.achievedMilestoneDates?.['fusion_net_gain']).toBe(d.toISOString());
        expect(achievedMilestoneDateInvariantViolations(macro)).toEqual([]);
    });

    it('achievedMilestoneDateInvariantViolations lists ids missing valid dates', () => {
        const macro = {
            achievedMilestones: ['a', 'b'],
            achievedMilestoneDates: { a: '2030-01-01T00:00:00.000Z' }
        } as unknown as MacroState;
        expect(achievedMilestoneDateInvariantViolations(macro)).toEqual(['b']);
    });
});
