import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { RandomNumberGenerator } from 'multiplayer-framework/shared';
import {
    recordPolicyVote,
    prunePolicyDecisions,
    prunePendingPolicyQuestionsByMacroGate,
    resolvePendingPolicyQuestionsByRealtimeDeadline,
    hasUnvotedPendingPolicy,
    getActiveHumanPlayerIds,
    queuePolicyQuestionsForMilestone,
    requeuePolicyQuestionsFromAchievedMilestones
} from '../policyQueue';
import type { PendingPolicyQuestion, PolicyDecision, PolicyQuestion } from '#lib/game/types/policy.js';
import { minimalMacro, minimalGameState, minimalCompany } from '#lib/game/ai/__tests__/aiTestHelpers.js';
import { MAX_POLICY_DECISIONS } from '#lib/game/constants/gameConstants.js';
import * as policyQuestions from '../policyQuestions';

function stubRng(v: number): RandomNumberGenerator {
    return { next: () => v } as RandomNumberGenerator;
}

function minimalPolicyQuestion(overrides: Partial<PolicyQuestion> = {}): PolicyQuestion {
    return {
        id: 'test_q',
        milestoneId: 'test',
        questionText: 'Test question?',
        baseProbability: 0.5,
        requirements: [],
        effectsYes: [],
        effectsNo: [],
        ...overrides
    };
}

function pendingQuestion(overrides: Partial<PendingPolicyQuestion> = {}): PendingPolicyQuestion {
    return {
        question: minimalPolicyQuestion(),
        votes: new Map(),
        deadline: new Date(Date.now() + 60_000),
        voteDeadlineAt: Date.now() + 60_000,
        resolved: false,
        ...overrides
    };
}

describe('recordPolicyVote', () => {
    it('returns error when question not found', () => {
        const macro = minimalMacro({ pendingPolicyQuestions: [] });
        const err = recordPolicyVote(macro, 'nonexistent', 'p1', 'yes', 1000);
        expect(err).toBe('Policy question not found or already resolved');
    });

    it('returns error on duplicate vote', () => {
        const pq = pendingQuestion();
        pq.votes.set('p1', { vote: 'yes', lobbyDollars: 1000 });
        const macro = minimalMacro({ pendingPolicyQuestions: [pq] });
        const err = recordPolicyVote(macro, pq.question.id, 'p1', 'no', 2000);
        expect(err).toBe('You have already voted on this question');
    });

    it('returns error when lobbyDollars is negative', () => {
        const pq = pendingQuestion();
        const macro = minimalMacro({ pendingPolicyQuestions: [pq] });
        const err = recordPolicyVote(macro, pq.question.id, 'p1', 'yes', -1);
        expect(err).toBe('Lobby dollars must be non-negative');
    });

    it('returns error when lobbyDollars is not finite', () => {
        const pq = pendingQuestion();
        const macro = minimalMacro({ pendingPolicyQuestions: [pq] });
        expect(recordPolicyVote(macro, pq.question.id, 'p1', 'yes', Number.NaN)).toBe(
            'Lobby dollars must be a finite number'
        );
        expect(recordPolicyVote(macro, pq.question.id, 'p1', 'yes', Number.POSITIVE_INFINITY)).toBe(
            'Lobby dollars must be a finite number'
        );
    });

    it('returns null and stores vote on success', () => {
        const pq = pendingQuestion();
        const macro = minimalMacro({ pendingPolicyQuestions: [pq] });
        const err = recordPolicyVote(macro, pq.question.id, 'p1', 'yes', 5000);
        expect(err).toBeNull();
        expect(pq.votes.get('p1')).toEqual({ vote: 'yes', lobbyDollars: 5000 });
    });
});

describe('prunePolicyDecisions', () => {
    it('does nothing when size <= MAX_POLICY_DECISIONS', () => {
        const map = new Map<string, PolicyDecision>();
        for (let i = 0; i < MAX_POLICY_DECISIONS - 1; i++) {
            map.set(`q${i}`, {
                questionId: `q${i}`,
                outcome: 'yes',
                effectiveProbability: 0.5,
                resolvedAt: new Date(),
                votes: {}
            });
        }
        prunePolicyDecisions({ policyDecisions: map });
        expect(map.size).toBe(MAX_POLICY_DECISIONS - 1);
    });

    it('removes oldest entries when size > MAX_POLICY_DECISIONS', () => {
        const map = new Map<string, PolicyDecision>();
        const n = MAX_POLICY_DECISIONS + 10;
        for (let i = 0; i < n; i++) {
            map.set(`q${i}`, {
                questionId: `q${i}`,
                outcome: 'yes',
                effectiveProbability: 0.5,
                resolvedAt: new Date(),
                votes: {}
            });
        }
        prunePolicyDecisions({ policyDecisions: map });
        expect(map.size).toBe(MAX_POLICY_DECISIONS);
        expect(map.has('q0')).toBe(false);
        expect(map.has(`q${n - 1}`)).toBe(true);
    });
});

describe('resolvePendingPolicyQuestionsByRealtimeDeadline', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('resolves question when all humans voted and appends event', () => {
        const pq = pendingQuestion();
        pq.votes.set('p1', { vote: 'yes', lobbyDollars: 0 });
        const macro = minimalMacro({
            pendingPolicyQuestions: [pq],
            policyDecisions: new Map()
        });
        const state = minimalGameState({ macro });
        const humanPlayerIds = new Set(['p1']);

        const result = resolvePendingPolicyQuestionsByRealtimeDeadline(state, humanPlayerIds, Date.now(), stubRng(0.1));

        expect(result).toBe(true);
        expect(macro.policyDecisions.has(pq.question.id)).toBe(true);
        expect(macro.policyDecisions.get(pq.question.id)?.outcome).toBe('yes');
        expect(state.eventLog.some(e => e.type === 'policy_resolved')).toBe(true);
        expect(macro.pendingPolicyQuestions.filter(p => !p.resolved).length).toBe(0);
        expect(macro.resolvedPolicyQuestionIds?.has(pq.question.id)).toBe(true);
    });

    it('resolves question when vote deadline passed', () => {
        const pq = pendingQuestion({ voteDeadlineAt: Date.now() - 1000 });
        const macro = minimalMacro({
            pendingPolicyQuestions: [pq],
            policyDecisions: new Map()
        });
        const state = minimalGameState({ macro });
        const humanPlayerIds = new Set<string>();

        const result = resolvePendingPolicyQuestionsByRealtimeDeadline(state, humanPlayerIds, Date.now(), stubRng(0.9));

        expect(result).toBe(true);
        expect(macro.policyDecisions.get(pq.question.id)?.outcome).toBe('no');
    });

    it('returns false when nothing to resolve', () => {
        const pq = pendingQuestion();
        const macro = minimalMacro({ pendingPolicyQuestions: [pq], policyDecisions: new Map() });
        const state = minimalGameState({ macro });
        const humanPlayerIds = new Set(['p1']);

        const result = resolvePendingPolicyQuestionsByRealtimeDeadline(state, humanPlayerIds, Date.now(), stubRng(0));

        expect(result).toBe(false);
        expect(macro.policyDecisions.size).toBe(0);
    });
});

describe('getActiveHumanPlayerIds', () => {
    it('excludes away player so time can advance when present player votes', () => {
        const state = minimalGameState();
        const c1 = minimalCompany({ id: 'c1', founderId: 'p1', status: 'active' });
        const c2 = minimalCompany({ id: 'c2', founderId: 'p2', status: 'active', name: 'Co2' });
        state.companies = new Map([
            [c1.id, c1],
            [c2.id, c2]
        ]);
        state.macro.awayPlayerId = 'p2';
        const active = getActiveHumanPlayerIds(state, new Set(['p1', 'p2']));
        expect(active.has('p1')).toBe(true);
        expect(active.has('p2')).toBe(false);
    });
});

describe('requeuePolicyQuestionsFromAchievedMilestones', () => {
    it('queues fusion_commons once energy_developing_transition is yes (same-milestone prerequisite)', () => {
        const decision: PolicyDecision = {
            questionId: 'energy_developing_transition',
            outcome: 'yes',
            effectiveProbability: 0.5,
            resolvedAt: new Date(),
            votes: {}
        };
        const macro = minimalMacro({
            achievedMilestones: ['fusion_1_percent'],
            policyDecisions: new Map([['energy_developing_transition', decision]]),
            pendingPolicyQuestions: []
        });
        requeuePolicyQuestionsFromAchievedMilestones(macro, Date.now());
        expect(macro.pendingPolicyQuestions.some(p => p.question.id === 'fusion_commons')).toBe(true);
    });

    it('does not queue fusion_commons when energy_developing_transition is no', () => {
        const decision: PolicyDecision = {
            questionId: 'energy_developing_transition',
            outcome: 'no',
            effectiveProbability: 0.5,
            resolvedAt: new Date(),
            votes: {}
        };
        const macro = minimalMacro({
            achievedMilestones: ['fusion_1_percent'],
            policyDecisions: new Map([['energy_developing_transition', decision]]),
            pendingPolicyQuestions: []
        });
        requeuePolicyQuestionsFromAchievedMilestones(macro, Date.now());
        expect(macro.pendingPolicyQuestions.some(p => p.question.id === 'fusion_commons')).toBe(false);
    });
});

describe('queuePolicyQuestionsForMilestone', () => {
    it('does not queue btc monetary questions at advanced_llms when fiat confidence is high', () => {
        const macro = minimalMacro({
            fiatConfidence: 100,
            policyDecisions: new Map(),
            pendingPolicyQuestions: [],
            resolvedPolicyQuestionIds: new Set()
        });
        queuePolicyQuestionsForMilestone(macro, 'advanced_llms', Date.now());
        expect(macro.pendingPolicyQuestions.some(p => p.question.id === 'btc_public_obligations_btc')).toBe(false);
        expect(macro.pendingPolicyQuestions.some(p => p.question.id === 'btc_public_sector_holdings')).toBe(false);
        expect(macro.pendingPolicyQuestions.some(p => p.question.id === 'wealth_taxes')).toBe(true);
    });

    it('does not queue a question id already in resolvedPolicyQuestionIds (e.g. after policyDecisions prune)', () => {
        const q = minimalPolicyQuestion({ id: 'repeat_id', milestoneId: 'mile_x' });
        const spy = vi.spyOn(policyQuestions, 'getPolicyQuestionsForMilestone').mockReturnValue([q]);
        const macro = minimalMacro({
            policyDecisions: new Map(),
            pendingPolicyQuestions: [],
            resolvedPolicyQuestionIds: new Set(['repeat_id'])
        });
        queuePolicyQuestionsForMilestone(macro, 'mile_x', Date.now());
        expect(macro.pendingPolicyQuestions).toHaveLength(0);
        spy.mockRestore();
    });

    it('auto-resolves scenario-tagged questions without enqueueing when policyScenario is set', () => {
        const tagged = minimalPolicyQuestion({
            id: 'scenario_q',
            milestoneId: 'mile_x',
            scenarioAxes: { cryptoPro: 'no' }
        });
        const spy = vi.spyOn(policyQuestions, 'getPolicyQuestionsForMilestone').mockReturnValue([tagged]);
        const macro = minimalMacro({
            policyDecisions: new Map(),
            pendingPolicyQuestions: [],
            resolvedPolicyQuestionIds: new Set()
        });
        const state = minimalGameState({
            macro,
            config: {
                ...minimalGameState().config,
                policyScenario: 'pro-crypto'
            }
        });
        queuePolicyQuestionsForMilestone(macro, 'mile_x', Date.now(), 60_000, state, stubRng(0.99));
        expect(macro.pendingPolicyQuestions).toHaveLength(0);
        expect(macro.policyOutcomeLedger?.get('scenario_q')).toBe('no');
        expect(macro.resolvedPolicyQuestionIds?.has('scenario_q')).toBe(true);
        expect(state.eventLog.some(e => e.type === 'policy_resolved')).toBe(true);
        spy.mockRestore();
    });
});

describe('prunePendingPolicyQuestionsByMacroGate', () => {
    it('removes unresolved btc rows when fiat confidence is above the gate', () => {
        const staleEmbeddedQuestion = minimalPolicyQuestion({
            id: 'btc_public_obligations_btc',
            milestoneId: 'advanced_llms'
        });
        const macro = minimalMacro({
            fiatConfidence: 100,
            pendingPolicyQuestions: [
                pendingQuestion({ question: staleEmbeddedQuestion }),
                pendingQuestion({
                    question: minimalPolicyQuestion({ id: 'wealth_taxes', milestoneId: 'advanced_llms' })
                })
            ]
        });
        prunePendingPolicyQuestionsByMacroGate(macro);
        expect(macro.pendingPolicyQuestions.map(p => p.question.id)).toEqual(['wealth_taxes']);
    });

    it('keeps btc rows when fiat confidence is below the gate', () => {
        const macro = minimalMacro({
            fiatConfidence: 45,
            pendingPolicyQuestions: [
                pendingQuestion({
                    question: minimalPolicyQuestion({
                        id: 'btc_public_obligations_btc',
                        milestoneId: 'advanced_llms'
                    })
                })
            ]
        });
        prunePendingPolicyQuestionsByMacroGate(macro);
        expect(macro.pendingPolicyQuestions).toHaveLength(1);
    });
});

describe('hasUnvotedPendingPolicy', () => {
    it('returns false when no human players', () => {
        const pq = pendingQuestion();
        const macro = minimalMacro({ pendingPolicyQuestions: [pq] });
        expect(hasUnvotedPendingPolicy(macro, new Set())).toBe(false);
    });

    it('returns true when at least one human has not voted', () => {
        const pq = pendingQuestion();
        const macro = minimalMacro({ pendingPolicyQuestions: [pq] });
        expect(hasUnvotedPendingPolicy(macro, new Set(['p1', 'p2']))).toBe(true);
    });

    it('returns false when all humans voted', () => {
        const pq = pendingQuestion();
        pq.votes.set('p1', { vote: 'yes', lobbyDollars: 0 });
        pq.votes.set('p2', { vote: 'no', lobbyDollars: 0 });
        const macro = minimalMacro({ pendingPolicyQuestions: [pq] });
        expect(hasUnvotedPendingPolicy(macro, new Set(['p1', 'p2']))).toBe(false);
    });
});
