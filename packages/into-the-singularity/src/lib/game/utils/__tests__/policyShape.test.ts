import { describe, expect, it } from 'vitest';
import {
    ensureVotesMap,
    getPlayerPolicyVote,
    hasPlayerPolicyVote,
    questionIdHasRecordedDecision
} from '../policyShape';
import type { PendingPolicyQuestion, PolicyVote } from '#lib/game/types/policy.js';

function makeQuestion(votes: Map<string, PolicyVote> | Record<string, PolicyVote>): PendingPolicyQuestion {
    return {
        question: { id: 'q1' } as PendingPolicyQuestion['question'],
        votes: votes as PendingPolicyQuestion['votes'],
        deadline: new Date(0),
        resolved: false
    };
}

describe('policyShape helpers', () => {
    it('hasPlayerPolicyVote handles Map and Record votes', () => {
        const mapQuestion = makeQuestion(new Map([['p1', { vote: 'yes', lobbyDollars: 0 }]]));
        const recordQuestion = makeQuestion({ p1: { vote: 'no', lobbyDollars: 0 } });
        expect(hasPlayerPolicyVote(mapQuestion, 'p1')).toBe(true);
        expect(hasPlayerPolicyVote(recordQuestion, 'p1')).toBe(true);
        expect(hasPlayerPolicyVote(mapQuestion, 'p2')).toBe(false);
        expect(hasPlayerPolicyVote(recordQuestion, null)).toBe(false);
    });

    it('getPlayerPolicyVote returns the vote for both shapes', () => {
        const vote: PolicyVote = { vote: 'yes', lobbyDollars: 100 };
        expect(getPlayerPolicyVote(makeQuestion(new Map([['p1', vote]])), 'p1')).toEqual(vote);
        expect(getPlayerPolicyVote(makeQuestion({ p1: vote }), 'p1')).toEqual(vote);
        expect(getPlayerPolicyVote(makeQuestion(new Map()), null)).toBeUndefined();
    });

    it('questionIdHasRecordedDecision handles Map and Record decisions', () => {
        expect(questionIdHasRecordedDecision(new Map([['q1', {} as never]]), 'q1')).toBe(true);
        expect(questionIdHasRecordedDecision({ q1: {} as never }, 'q1')).toBe(true);
        expect(questionIdHasRecordedDecision(undefined, 'q1')).toBe(false);
        expect(questionIdHasRecordedDecision(null, 'q1')).toBe(false);
    });

    it('ensureVotesMap converts a Record in place and returns the Map', () => {
        const pq = makeQuestion({ p1: { vote: 'yes', lobbyDollars: 0 } });
        const result = ensureVotesMap(pq);
        expect(result).toBeInstanceOf(Map);
        expect(pq.votes).toBe(result);
        expect(result.get('p1')?.vote).toBe('yes');
    });

    it('ensureVotesMap returns the existing Map without copying', () => {
        const map = new Map<string, PolicyVote>([['p1', { vote: 'yes', lobbyDollars: 0 }]]);
        const pq = makeQuestion(map);
        expect(ensureVotesMap(pq)).toBe(map);
    });
});
