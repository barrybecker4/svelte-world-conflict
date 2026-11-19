import { describe, it, expect } from 'vitest';
import { buildPolicySyncPresentation, applyPolicySyncPresentationToData } from '../policySyncPresentation';
import { minimalGameState, minimalMacro, minimalCompany } from '#lib/game/fixtures/minimalGameStateFixture.js';
import type { GameStateData, PendingPolicyQuestion, PlayerRecord } from '#lib/game/types.js';

const humanPlayer: PlayerRecord = {
    playerId: 'p1',
    name: 'Human',
    isAI: false,
    companyId: 'c1',
    joinedAt: Date.now()
};

function pendingQuestion(id: string): PendingPolicyQuestion {
    return {
        question: {
            id,
            milestoneId: 'test',
            questionText: 'Test?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [],
            effectsNo: []
        },
        votes: new Map(),
        deadline: new Date(Date.now() + 60_000),
        voteDeadlineAt: Date.now() + 60_000,
        resolved: false
    };
}

describe('buildPolicySyncPresentation', () => {
    it('returns empty when no policy activity', () => {
        const state = minimalGameState();
        expect(buildPolicySyncPresentation(state, [humanPlayer], false)).toEqual({
            policyPauseForHumanVotes: false,
            pendingPolicyQuestions: []
        });
    });

    it('includes pending rows and pause flag when humans must vote', () => {
        const state = minimalGameState();
        const pq = pendingQuestion('wealth_taxes');
        state.macro = minimalMacro({ pendingPolicyQuestions: [pq] });
        state.companies.set('c1', minimalCompany({ id: 'c1', founderId: 'p1' }));

        const slice = buildPolicySyncPresentation(state, [humanPlayer], false);
        expect(slice.policyPauseForHumanVotes).toBe(true);
        expect(slice.pendingPolicyQuestions).toHaveLength(1);
        expect(slice.pendingPolicyQuestions?.[0].question.id).toBe('wealth_taxes');
    });

    it('includes cleared pending when policy just resolved', () => {
        const state = minimalGameState();
        state.macro = minimalMacro({ pendingPolicyQuestions: [] });

        const slice = buildPolicySyncPresentation(state, [humanPlayer], true);
        expect(slice.pendingPolicyQuestions).toEqual([]);
    });

    it('clears stale pending on clients when server has no unresolved rows', () => {
        const state = minimalGameState();
        state.macro = minimalMacro({
            pendingPolicyQuestions: [],
            policyDecisions: new Map([
                [
                    'wealth_taxes',
                    {
                        questionId: 'wealth_taxes',
                        outcome: 'no',
                        effectiveProbability: 0.5,
                        resolvedAt: new Date(),
                        votes: {}
                    }
                ]
            ])
        });

        const slice = buildPolicySyncPresentation(state, [humanPlayer], false);
        expect(slice.policyPauseForHumanVotes).toBe(false);
        expect(slice.pendingPolicyQuestions).toEqual([]);
    });
});

describe('applyPolicySyncPresentationToData', () => {
    it('merges policy fields into macro on wire state', () => {
        const state = { macro: { pendingPolicyQuestions: [] } } as unknown as GameStateData;
        const pending = [{ question: { id: 'q1' }, resolved: false, votes: {} }] as PendingPolicyQuestion[];

        applyPolicySyncPresentationToData(state, {
            policyPauseForHumanVotes: true,
            pendingPolicyQuestions: pending
        });

        expect(state.macro?.policyPauseForHumanVotes).toBe(true);
        expect(state.macro?.pendingPolicyQuestions).toHaveLength(1);
    });
});
