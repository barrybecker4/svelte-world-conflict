import { describe, it, expect } from 'vitest';
import {
    mergePendingPolicyVotesFromCurrent,
    registerLocalPolicyVoteAck,
    clearLocalPolicyVoteAck
} from '../mergePendingPolicyVotes';
import type { GameState, PendingPolicyQuestion, PolicyVote } from '$lib/game/types';

function makePQ(
    id: string,
    votes: Map<string, { vote: 'yes' | 'no'; lobbyDollars: number }>,
    resolved = false
): PendingPolicyQuestion {
    return {
        question: {
            id,
            milestoneId: 'm1',
            questionText: 'Q',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [],
            effectsNo: []
        },
        resolved,
        votes,
        deadline: new Date(),
        voteDeadlineAt: Date.now() + 60_000
    } as PendingPolicyQuestion;
}

function minimalState(
    pending: PendingPolicyQuestion[],
    policyDecisions?: Map<string, unknown>,
    eventLog?: { type: string; data?: Record<string, unknown> }[]
): GameState {
    return {
        macro: {
            pendingPolicyQuestions: pending,
            policyDecisions: policyDecisions ?? new Map()
        } as GameState['macro'],
        eventLog: eventLog as GameState['eventLog']
    } as GameState;
}

describe('mergePendingPolicyVotesFromCurrent', () => {
    it('copies this player vote from current when incoming snapshot omits it', () => {
        const mine = { vote: 'yes' as const, lobbyDollars: 0 };
        const current = minimalState([makePQ('q1', new Map([['p1', mine]]))]);
        const incoming = minimalState([makePQ('q1', new Map())]);

        mergePendingPolicyVotesFromCurrent(current, incoming, 'p1');

        const q = incoming.macro.pendingPolicyQuestions[0];
        expect(q.votes instanceof Map ? q.votes.get('p1') : null).toEqual(mine);
    });

    it('does not overwrite when incoming already has the vote', () => {
        const a = { vote: 'yes' as const, lobbyDollars: 0 };
        const b = { vote: 'no' as const, lobbyDollars: 0 };
        const current = minimalState([makePQ('q1', new Map([['p1', a]]))]);
        const incoming = minimalState([makePQ('q1', new Map([['p1', b]]))]);

        mergePendingPolicyVotesFromCurrent(current, incoming, 'p1');

        expect(incoming.macro.pendingPolicyQuestions[0].votes.get('p1')).toEqual(b);
    });

    it('does nothing when no current state', () => {
        const incoming = minimalState([makePQ('q1', new Map())]);
        mergePendingPolicyVotesFromCurrent(null, incoming, 'p1');
        expect(incoming.macro.pendingPolicyQuestions[0].votes.size).toBe(0);
    });

    it('does not rehydrate from current when incoming pending list is empty (server authoritative)', () => {
        const current = minimalState([makePQ('q1', new Map())]);
        const incoming = minimalState([]);
        mergePendingPolicyVotesFromCurrent(current, incoming, 'p1');

        expect(incoming.macro.pendingPolicyQuestions).toHaveLength(0);
    });

    it('keeps empty pending when incoming eventLog has policy_resolved and current still stale', () => {
        const current = minimalState([makePQ('q1', new Map())]);
        const incoming = minimalState([], new Map(), [{ type: 'policy_resolved', data: { questionId: 'q1' } }]);
        mergePendingPolicyVotesFromCurrent(current, incoming, 'p1');

        expect(incoming.macro.pendingPolicyQuestions).toHaveLength(0);
    });

    it('strips a question already decided in policyDecisions (stale WS)', () => {
        const current = minimalState([], new Map([['q1', { outcome: 'yes', questionId: 'q1' }]]));
        const incoming = minimalState([makePQ('q1', new Map())]);

        mergePendingPolicyVotesFromCurrent(current, incoming, 'p1');

        expect(incoming.macro.pendingPolicyQuestions).toHaveLength(0);
    });

    it('strips decided question and keeps other unresolved questions', () => {
        const current = minimalState([], new Map([['q1', { outcome: 'no', questionId: 'q1' }]]));
        const incoming = minimalState([makePQ('q1', new Map()), makePQ('q2', new Map())]);

        mergePendingPolicyVotesFromCurrent(current, incoming, 'p1');

        expect(incoming.macro.pendingPolicyQuestions).toHaveLength(1);
        expect(incoming.macro.pendingPolicyQuestions[0].question.id).toBe('q2');
    });

    it('strips pending when only incoming snapshot has policyDecisions (current still stale)', () => {
        const current = minimalState([makePQ('q1', new Map())]);
        const incoming = minimalState(
            [makePQ('q1', new Map())],
            new Map([['q1', { outcome: 'yes', questionId: 'q1' }]])
        );

        mergePendingPolicyVotesFromCurrent(current, incoming, 'p1');

        expect(incoming.macro.pendingPolicyQuestions).toHaveLength(0);
    });

    it('copies vote from current when that row was marked resolved locally but incoming repeats the same question', () => {
        const mine = { vote: 'yes' as const, lobbyDollars: 0 };
        const current = minimalState([makePQ('q1', new Map([['p1', mine]]), true)]);
        const incoming = minimalState([makePQ('q1', new Map())]);

        mergePendingPolicyVotesFromCurrent(current, incoming, 'p1');

        const q = incoming.macro.pendingPolicyQuestions[0];
        expect(q.votes instanceof Map ? q.votes.get('p1') : null).toEqual(mine);
    });

    it('strips pending when current eventLog has policy_resolved (decisions map may be pruned)', () => {
        const current = minimalState([], new Map(), [{ type: 'policy_resolved', data: { questionId: 'q1' } }]);
        const incoming = minimalState([makePQ('q1', new Map())]);

        mergePendingPolicyVotesFromCurrent(current, incoming, 'p1');

        expect(incoming.macro.pendingPolicyQuestions).toHaveLength(0);
    });

    it('strips pending when only incoming eventLog has policy_resolved (vote HTTP ahead of client log)', () => {
        const current = minimalState([makePQ('q1', new Map())]);
        const incoming = minimalState([makePQ('q1', new Map())], new Map(), [
            { type: 'policy_resolved', data: { questionId: 'q1' } }
        ]);

        mergePendingPolicyVotesFromCurrent(current, incoming, 'p1');

        expect(incoming.macro.pendingPolicyQuestions).toHaveLength(0);
    });

    it('applies registerLocalPolicyVoteAck when broadcast omits vote and current pending row is gone', () => {
        registerLocalPolicyVoteAck('g1', 'p1', 'q1', 'yes', 0);
        const current = minimalState([]);
        const incoming = minimalState([makePQ('q1', new Map())]);

        mergePendingPolicyVotesFromCurrent(current, incoming, 'p1', 'g1');

        const q = incoming.macro.pendingPolicyQuestions[0];
        expect(q.votes instanceof Map ? q.votes.get('p1') : null).toEqual({ vote: 'yes', lobbyDollars: 0 });
        clearLocalPolicyVoteAck('g1', 'p1', 'q1');
    });

    it('copies co-player votes from current when incoming snapshot omits them', () => {
        const p1: PolicyVote = { vote: 'yes', lobbyDollars: 0 };
        const p2: PolicyVote = { vote: 'no', lobbyDollars: 0 };
        const currentVotes = new Map<string, PolicyVote>([
            ['p1', p1],
            ['p2', p2]
        ]);
        const current = minimalState([makePQ('q1', currentVotes)]);
        const incoming = minimalState([makePQ('q1', new Map<string, PolicyVote>([['p1', p1]]))]);

        mergePendingPolicyVotesFromCurrent(current, incoming, 'p1');

        const q = incoming.macro.pendingPolicyQuestions[0];
        expect(q.votes instanceof Map ? q.votes.get('p2') : null).toEqual(p2);
    });
});
