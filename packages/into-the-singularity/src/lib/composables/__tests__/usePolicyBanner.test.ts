import { describe, expect, it } from 'vitest';
import {
    formatPolicyCountdown,
    getEarliestPolicyDeadlineAt,
    getFirstUnresolvedPendingPolicyQuestion,
    getHasDealPending,
    getHasPolicyVotePending,
    getPendingPolicyQuestion
} from '../usePolicyBanner';

describe('usePolicyBanner helpers', () => {
    it('returns the first unresolved question the player has not voted on', () => {
        const firstQuestion = {
            resolved: false,
            question: { id: 'q1' },
            votes: new Map([['player-1', true]])
        };
        const secondQuestion = {
            resolved: false,
            question: { id: 'q2' },
            votes: { 'player-2': true }
        };

        expect(
            getPendingPolicyQuestion(
                { pendingPolicyQuestions: [firstQuestion, secondQuestion] } as never,
                'player-1',
                true
            )
        ).toBe(secondQuestion);
    });

    it('detects pending policy votes and pending deals from maps or records', () => {
        expect(
            getHasPolicyVotePending({
                pendingPolicyQuestions: [{ resolved: false }, { resolved: true }]
            } as never)
        ).toBe(true);

        expect(
            getHasDealPending({
                proposals: new Map([
                    ['proposal-1', { status: 'accepted' }],
                    ['proposal-2', { status: 'pending' }]
                ])
            })
        ).toBe(true);

        expect(
            getHasDealPending({
                proposals: {
                    'proposal-1': { status: 'accepted' },
                    'proposal-2': { status: 'pending' }
                }
            })
        ).toBe(true);
    });

    it('has pending policy globally but no vote for this player when they already voted', () => {
        const pq = {
            resolved: false,
            question: { id: 'q1' },
            votes: new Map([['player-1', { vote: 'yes' as const, lobbyDollars: 0 }]])
        };
        const macro = { pendingPolicyQuestions: [pq] } as never;
        expect(getHasPolicyVotePending(macro)).toBe(true);
        expect(getPendingPolicyQuestion(macro, 'player-1', true)).toBeNull();
        expect(getFirstUnresolvedPendingPolicyQuestion(macro, 'player-1', true)).toBe(pq);
    });

    it('treats optimistic client vote ids as already voted (stale snapshot)', () => {
        const pq = {
            resolved: false,
            question: { id: 'q1' },
            votes: new Map<string, { vote: 'yes'; lobbyDollars: 0 }>()
        };
        const macro = { pendingPolicyQuestions: [pq] } as never;
        const optimistic = new Set(['q1']);
        expect(getPendingPolicyQuestion(macro, 'player-1', true, optimistic)).toBeNull();
    });

    it('formats countdown text and finds the earliest deadline', () => {
        expect(formatPolicyCountdown(undefined, 1000)).toBeNull();
        expect(formatPolicyCountdown(10_000, 10_000)).toBe('0:00');
        expect(formatPolicyCountdown(70_000, 0)).toBe('1:10');

        expect(
            getEarliestPolicyDeadlineAt({
                pendingPolicyQuestions: [
                    { resolved: false, voteDeadlineAt: 20_000 },
                    { resolved: true, voteDeadlineAt: 10_000 },
                    { resolved: false, voteDeadlineAt: 15_000 }
                ]
            } as never)
        ).toBe(15_000);
    });
});
