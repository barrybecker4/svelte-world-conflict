import { describe, it, expect } from 'vitest';
import {
    assertPendingVotesMap,
    shouldResolvePendingQuestion,
    collectQuestionsToResolve,
    recordAbstainsForNonVoters
} from '../policyResolution';
import type { PendingPolicyQuestion, PolicyQuestion } from '#lib/game/types/policy.js';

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

describe('assertPendingVotesMap', () => {
    it('throws when votes is not a Map', () => {
        const pq = pendingQuestion();
        (pq as unknown as { votes: unknown }).votes = {};
        expect(() => assertPendingVotesMap(pq)).toThrow(
            'PendingPolicyQuestion.votes must be a Map; state may not be deserialized'
        );
    });
});

describe('shouldResolvePendingQuestion', () => {
    it('returns false when already resolved', () => {
        const pq = pendingQuestion({ resolved: true });
        expect(shouldResolvePendingQuestion(pq, new Set(['p1']), Date.now())).toBe(false);
    });

    it('returns true when vote deadline passed', () => {
        const pq = pendingQuestion({ voteDeadlineAt: Date.now() - 1000 });
        expect(shouldResolvePendingQuestion(pq, new Set<string>(), Date.now())).toBe(true);
    });

    it('returns true when vote deadline is missing (cannot freeze time)', () => {
        const pq = pendingQuestion({ voteDeadlineAt: undefined });
        expect(shouldResolvePendingQuestion(pq, new Set(['p1']), Date.now())).toBe(true);
    });

    it('returns false when deadline in future and not all humans voted', () => {
        const pq = pendingQuestion({ voteDeadlineAt: Date.now() + 60_000 });
        expect(shouldResolvePendingQuestion(pq, new Set(['p1', 'p2']), Date.now())).toBe(false);
    });

    it('returns true when all humans voted', () => {
        const pq = pendingQuestion();
        pq.votes.set('p1', { vote: 'yes', lobbyDollars: 0 });
        pq.votes.set('p2', { vote: 'no', lobbyDollars: 0 });
        expect(shouldResolvePendingQuestion(pq, new Set(['p1', 'p2']), Date.now())).toBe(true);
    });

    it('returns false when human set empty and deadline not passed', () => {
        const pq = pendingQuestion({ voteDeadlineAt: Date.now() + 60_000 });
        expect(shouldResolvePendingQuestion(pq, new Set(), Date.now())).toBe(false);
    });
});

describe('collectQuestionsToResolve', () => {
    it('collects only questions that should resolve', () => {
        const open = pendingQuestion({ voteDeadlineAt: Date.now() + 60_000 });
        const expired = pendingQuestion({ voteDeadlineAt: Date.now() - 1 });
        const allVoted = pendingQuestion({ voteDeadlineAt: Date.now() + 60_000 });
        allVoted.votes.set('a', { vote: 'yes', lobbyDollars: 0 });
        const list = [open, expired, allVoted];
        const out = collectQuestionsToResolve(list, new Set(['a']), Date.now());
        expect(out).toContain(expired);
        expect(out).toContain(allVoted);
        expect(out).not.toContain(open);
    });
});

describe('recordAbstainsForNonVoters', () => {
    it('fills abstain for humans who never voted and leaves existing votes', () => {
        const pq = pendingQuestion();
        pq.votes.set('p1', { vote: 'yes', lobbyDollars: 1000 });
        recordAbstainsForNonVoters(pq, new Set(['p1', 'p2', 'p3']));
        expect(pq.votes.get('p1')).toEqual({ vote: 'yes', lobbyDollars: 1000 });
        expect(pq.votes.get('p2')).toEqual({ vote: 'abstain', lobbyDollars: 0 });
        expect(pq.votes.get('p3')).toEqual({ vote: 'abstain', lobbyDollars: 0 });
    });
});
