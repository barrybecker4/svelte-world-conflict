import { describe, it, expect } from 'vitest';
import {
    getPendingQuestionForecastProbability,
    getPolicyForecastMeterState,
    committedVotesExceptPlayer,
    getForecastProbabilityForVotes
} from '../policyForecast';
import { calculateEffectiveProbability } from '../lobbyProbability';
import type { PendingPolicyQuestion, PolicyQuestion } from '#lib/game/types/policy.js';
import { minimalGameState, minimalCompany } from '#lib/game/ai/__tests__/aiTestHelpers.js';

function minimalPolicyQuestion(overrides: Partial<PolicyQuestion> = {}): PolicyQuestion {
    return {
        id: 'test_q',
        milestoneId: 'test',
        questionText: 'Test question?',
        baseProbability: 0.4,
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

describe('getPendingQuestionForecastProbability', () => {
    it('matches calculateEffectiveProbability for two active humans', () => {
        const state = minimalGameState();
        const c1 = minimalCompany({ id: 'c1', founderId: 'p1', status: 'active' });
        const c2 = minimalCompany({ id: 'c2', founderId: 'p2', status: 'active', name: 'Co2' });
        state.companies = new Map([
            [c1.id, c1],
            [c2.id, c2]
        ]);
        const votes = new Map([
            ['p1', { vote: 'yes' as const, lobbyDollars: 10_000 }],
            ['p2', { vote: 'no' as const, lobbyDollars: 100_000 }]
        ]);
        const pq = pendingQuestion({ votes });
        const allHumans = new Set(['p1', 'p2']);
        const forecast = getPendingQuestionForecastProbability(state, pq, allHumans);
        const expected = calculateEffectiveProbability(0.4, votes, 2);
        expect(forecast).toBe(expected);
    });

    it('uses active count 1 when the other human is away', () => {
        const state = minimalGameState();
        const c1 = minimalCompany({ id: 'c1', founderId: 'p1', status: 'active' });
        const c2 = minimalCompany({ id: 'c2', founderId: 'p2', status: 'active', name: 'Co2' });
        state.companies = new Map([
            [c1.id, c1],
            [c2.id, c2]
        ]);
        state.macro.awayPlayerId = 'p2';
        const votes = new Map([['p1', { vote: 'yes' as const, lobbyDollars: 50_000 }]]);
        const pq = pendingQuestion({ votes });
        const forecast = getPendingQuestionForecastProbability(state, pq, new Set(['p1', 'p2']));
        const expected = calculateEffectiveProbability(0.4, votes, 1);
        expect(forecast).toBe(expected);
    });

    it('accepts votes serialized as a plain object', () => {
        const state = minimalGameState();
        const c1 = minimalCompany({ id: 'c1', founderId: 'p1', status: 'active' });
        state.companies = new Map([[c1.id, c1]]);
        const pq = pendingQuestion({
            votes: { p1: { vote: 'yes' as const, lobbyDollars: 0 } } as unknown as PendingPolicyQuestion['votes']
        });
        const forecast = getPendingQuestionForecastProbability(state, pq, new Set(['p1']));
        expect(forecast).toBe(0.99);
    });
});

describe('committedVotesExceptPlayer', () => {
    it('drops the given player id', () => {
        const pq = pendingQuestion({
            votes: new Map([
                ['p1', { vote: 'yes' as const, lobbyDollars: 0 }],
                ['p2', { vote: 'yes' as const, lobbyDollars: 100 }]
            ])
        });
        const rest = committedVotesExceptPlayer(pq, 'p1');
        expect(rest.size).toBe(1);
        expect(rest.get('p2')).toEqual({ vote: 'yes', lobbyDollars: 100 });
    });
});

describe('getForecastProbabilityForVotes', () => {
    it('matches calculateEffectiveProbability with the same n', () => {
        const state = minimalGameState();
        const c1 = minimalCompany({ id: 'c1', founderId: 'p1', status: 'active' });
        const c2 = minimalCompany({ id: 'c2', founderId: 'p2', status: 'active', name: 'Co2' });
        const c3 = minimalCompany({ id: 'c3', founderId: 'p3', status: 'active', name: 'Co3' });
        state.companies = new Map([
            [c1.id, c1],
            [c2.id, c2],
            [c3.id, c3]
        ]);
        const votes = new Map([
            ['p1', { vote: 'yes' as const, lobbyDollars: 0 }],
            ['p2', { vote: 'yes' as const, lobbyDollars: 0 }],
            ['p3', { vote: 'yes' as const, lobbyDollars: 500_000 }]
        ]);
        const allHumans = new Set(['p1', 'p2', 'p3']);
        const got = getForecastProbabilityForVotes(state, 0.42, votes, allHumans);
        const expected = calculateEffectiveProbability(0.42, votes, 3);
        expect(got).toBe(expected);
        expect(got).toBeGreaterThan(0.42);
    });
});

describe('getPolicyForecastMeterState', () => {
    it('reports submitted votes among active players only', () => {
        const state = minimalGameState();
        const c1 = minimalCompany({ id: 'c1', founderId: 'p1', status: 'active' });
        const c2 = minimalCompany({ id: 'c2', founderId: 'p2', status: 'active', name: 'Co2' });
        state.companies = new Map([
            [c1.id, c1],
            [c2.id, c2]
        ]);
        const votes = new Map([['p1', { vote: 'yes' as const, lobbyDollars: 0 }]]);
        const pq = pendingQuestion({ votes });
        const meter = getPolicyForecastMeterState(state, pq, new Set(['p1', 'p2']));
        expect(meter.activeVoterCount).toBe(2);
        expect(meter.submittedActiveVoteCount).toBe(1);
        expect(meter.baseProbability).toBe(0.4);
    });
});
