import { describe, it, expect, vi } from 'vitest';
import type { GameState, MacroState } from '../../types';
import { commitPolicyResolutionOutcome, createSyntheticPendingPolicyQuestion } from '../policyResolution';
import { POLICY_QUESTIONS } from '../policyQuestions';
import { rollPolicyNarrativesForNewMilestone } from '../policyNarrativeRolls';

function baseState(): GameState {
    const macro = {
        pendingCascades: [] as MacroState['pendingCascades'],
        occurredEventIds: [] as string[],
        achievedMilestones: [] as string[],
        policyDecisions: new Map(),
        policyOutcomeLedger: new Map<string, 'yes' | 'no'>(),
        resolvedPolicyQuestionIds: new Set<string>(),
        pendingPolicyQuestions: [],
        activeEvents: [],
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100, realEstate: 100 }
    } as unknown as MacroState;
    return {
        currentDate: new Date('2040-06-01'),
        macro,
        companies: new Map(),
        events: [],
        eventLog: [],
        proposals: new Map(),
        alliances: [],
        techMilestones: [],
        tickCount: 0,
        timeControl: {} as GameState['timeControl'],
        macroHistory: [],
        config: { startDate: new Date('2030-01-01') } as GameState['config']
    } as unknown as GameState;
}

describe('rollPolicyNarrativeCascades', () => {
    it('queues ai_world_government when ai_political_office resolves yes and roll succeeds', () => {
        const state = baseState();
        const q = POLICY_QUESTIONS.find(p => p.id === 'ai_political_office');
        if (!q) throw new Error('missing ai_political_office');
        const pq = createSyntheticPendingPolicyQuestion(q, Date.now());
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.01);
        try {
            commitPolicyResolutionOutcome(state, state.macro, pq, 'yes', 1, 'scenario_axis');
        } finally {
            randomSpy.mockRestore();
        }
        expect(state.macro.pendingCascades.some(c => c.eventId === 'ai_world_government')).toBe(true);
    });

    it('does not queue ai_world_government when roll fails', () => {
        const state = baseState();
        const q = POLICY_QUESTIONS.find(p => p.id === 'ai_political_office');
        if (!q) throw new Error('missing ai_political_office');
        const pq = createSyntheticPendingPolicyQuestion(q, Date.now());
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.99);
        try {
            commitPolicyResolutionOutcome(state, state.macro, pq, 'yes', 1, 'scenario_axis');
        } finally {
            randomSpy.mockRestore();
        }
        expect(state.macro.pendingCascades.some(c => c.eventId === 'ai_world_government')).toBe(false);
    });
});

describe('rollPolicyNarrativesForNewMilestone', () => {
    it('queues planetary_independence_war when mars_colony achieved and planetary_governance is yes', () => {
        const state = baseState();
        state.macro.policyOutcomeLedger!.set('planetary_governance', 'yes');
        const randomSpy = vi.spyOn(Math, 'random').mockReturnValue(0.01);
        try {
            rollPolicyNarrativesForNewMilestone(state, 'mars_colony');
        } finally {
            randomSpy.mockRestore();
        }
        expect(state.macro.pendingCascades.some(c => c.eventId === 'planetary_independence_war')).toBe(true);
    });
});
