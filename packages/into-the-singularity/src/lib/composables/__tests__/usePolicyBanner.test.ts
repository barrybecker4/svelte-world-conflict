import { describe, expect, it } from 'vitest';
import type { GameState, MacroState } from '#lib/game/types.js';
import {
    formatPolicyCountdown,
    getEarliestPolicyDeadlineAt,
    getFirstUnresolvedPendingPolicyQuestion,
    getHasDealPending,
    getHasPolicyVotePending,
    getPendingPolicyQuestion,
    hasPendingPolicyAwaitingActiveHumanVote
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

    it('does not keep policy banner pending when every active human has voted (stale unresolved row)', () => {
        const pq = {
            resolved: false,
            question: { id: 'q1' },
            votes: new Map([['player-1', { vote: 'yes' as const, lobbyDollars: 0 }]]),
            voteDeadlineAt: 99_000
        };
        const macro = {
            pendingPolicyQuestions: [pq],
            policyDecisions: new Map()
        };
        const gameState = {
            macro,
            companies: new Map([['c1', { founderId: 'player-1', status: 'active' as const }]])
        } as unknown as GameState;

        expect(
            hasPendingPolicyAwaitingActiveHumanVote(macro as unknown as MacroState, gameState, new Set(['player-1']))
        ).toBe(false);
        expect(getHasPolicyVotePending(macro as unknown as MacroState)).toBe(true);
    });

    it('does not keep policy banner pending when server policyPauseForHumanVotes is false', () => {
        const pq = {
            resolved: false,
            question: { id: 'wealth_taxes' },
            votes: new Map([
                ['player-1', { vote: 'yes' as const, lobbyDollars: 0 }],
                ['player-2', { vote: 'no' as const, lobbyDollars: 0 }]
            ]),
            voteDeadlineAt: 99_000
        };
        const macro = {
            pendingPolicyQuestions: [pq],
            policyDecisions: new Map(),
            policyPauseForHumanVotes: false
        };
        const gameState = {
            macro,
            companies: new Map([
                ['c1', { founderId: 'player-1', status: 'active' as const }],
                ['c2', { founderId: 'player-2', status: 'active' as const }]
            ])
        } as unknown as GameState;

        expect(
            hasPendingPolicyAwaitingActiveHumanVote(
                macro as unknown as MacroState,
                gameState,
                new Set(['player-1', 'player-2'])
            )
        ).toBe(false);
    });

    it('ignores pending rows that already have a policy decision recorded', () => {
        const stale = {
            resolved: false,
            question: { id: 'q1' },
            votes: new Map(),
            voteDeadlineAt: 99_000
        };
        const live = {
            resolved: false,
            question: { id: 'q2' },
            votes: new Map(),
            voteDeadlineAt: 88_000
        };
        const macro = {
            pendingPolicyQuestions: [stale, live],
            policyDecisions: new Map([['q1', { outcome: 'yes', questionId: 'q1' }]])
        } as never;
        expect(getHasPolicyVotePending(macro)).toBe(true);
        expect(getPendingPolicyQuestion(macro, 'player-1', true)).toBe(live);
        expect(getFirstUnresolvedPendingPolicyQuestion(macro, 'player-1', true)).toBe(live);
        expect(getEarliestPolicyDeadlineAt(macro)).toBe(88_000);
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
