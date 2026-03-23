import { describe, it, expect } from 'vitest';
import {
    isPolicyAlreadyResolvedError,
    parsePolicyVoteResponse,
    getNextUnvotedPolicyQuestion,
    STALE_POLICY_VOTE_ERROR
} from '../policyVoteHandler';

describe('isPolicyAlreadyResolvedError', () => {
    it('returns true only for the server stale-policy string', () => {
        expect(isPolicyAlreadyResolvedError(STALE_POLICY_VOTE_ERROR)).toBe(true);
    });

    it('returns false for partial or unrelated messages', () => {
        expect(isPolicyAlreadyResolvedError('Question already resolved')).toBe(false);
        expect(isPolicyAlreadyResolvedError('not found or already resolved')).toBe(false);
        expect(isPolicyAlreadyResolvedError('Network error')).toBe(false);
        expect(isPolicyAlreadyResolvedError('')).toBe(false);
    });
});

describe('parsePolicyVoteResponse', () => {
    it('returns success when response is ok', () => {
        const res = new Response('{}', { status: 200 });
        const parsed = parsePolicyVoteResponse(res, { gameState: {} as any });
        expect(parsed.kind).toBe('success');
        expect(parsed.gameState).toEqual({});
    });

    it('returns already_voted when message is already voted', () => {
        const res = new Response(JSON.stringify({ error: 'You have already voted on this question' }), {
            status: 400
        });
        const parsed = parsePolicyVoteResponse(res, {
            error: 'You have already voted on this question'
        });
        expect(parsed.kind).toBe('already_voted');
    });

    it('returns not_found_resolved when error matches server stale-policy string (404)', () => {
        const res = new Response(JSON.stringify({ error: STALE_POLICY_VOTE_ERROR }), {
            status: 404
        });
        const parsed = parsePolicyVoteResponse(res, {
            error: STALE_POLICY_VOTE_ERROR
        });
        expect(parsed.kind).toBe('not_found_resolved');
    });

    it('returns not_found_resolved for stale-policy string regardless of HTTP status', () => {
        const res = new Response(JSON.stringify({ error: STALE_POLICY_VOTE_ERROR }), {
            status: 403
        });
        const parsed = parsePolicyVoteResponse(res, {
            error: STALE_POLICY_VOTE_ERROR
        });
        expect(parsed.kind).toBe('not_found_resolved');
    });

    it('returns error for other non-ok responses', () => {
        const res = new Response('', { status: 500 });
        const parsed = parsePolicyVoteResponse(res, { error: 'Server error' });
        expect(parsed.kind).toBe('error');
        expect(parsed.message).toBe('Server error');
    });
});

describe('getNextUnvotedPolicyQuestion', () => {
    const pending = [
        {
            question: { id: 'q1' },
            resolved: false,
            voteDeadlineAt: 0,
            votes: new Map()
        },
        {
            question: { id: 'q2' },
            resolved: false,
            voteDeadlineAt: 0,
            votes: new Map()
        }
    ] as any;

    it('returns null when no pending or no playerId or company not active', () => {
        expect(getNextUnvotedPolicyQuestion([], 'p1', 'active', new Set())).toBe(null);
        expect(getNextUnvotedPolicyQuestion(pending, null, 'active', new Set())).toBe(null);
        expect(getNextUnvotedPolicyQuestion(pending, 'p1', 'bankrupt', new Set())).toBe(null);
    });

    it('returns first unvoted question', () => {
        const next = getNextUnvotedPolicyQuestion(pending, 'p1', 'active', new Set());
        expect(next?.question.id).toBe('q1');
    });

    it('skips voted questions', () => {
        const voted = new Set(['q1']);
        const next = getNextUnvotedPolicyQuestion(pending, 'p1', 'active', voted);
        expect(next?.question.id).toBe('q2');
    });

    it('returns null when all voted', () => {
        const voted = new Set(['q1', 'q2']);
        const next = getNextUnvotedPolicyQuestion(pending, 'p1', 'active', voted);
        expect(next).toBe(null);
    });

    it('skips questions already voted by this player from server Map votes', () => {
        const withServerVote = [
            {
                question: { id: 'q1' },
                resolved: false,
                voteDeadlineAt: 0,
                votes: new Map([['p1', { vote: 'yes', lobbyDollars: 0 }]])
            },
            {
                question: { id: 'q2' },
                resolved: false,
                voteDeadlineAt: 0,
                votes: new Map()
            }
        ] as any;
        const next = getNextUnvotedPolicyQuestion(withServerVote, 'p1', 'active', new Set());
        expect(next?.question.id).toBe('q2');
    });

    it('skips questions already voted by this player from server object votes', () => {
        const withServerVoteObject = [
            {
                question: { id: 'q1' },
                resolved: false,
                voteDeadlineAt: 0,
                votes: { p1: { vote: 'yes', lobbyDollars: 0 } }
            },
            {
                question: { id: 'q2' },
                resolved: false,
                voteDeadlineAt: 0,
                votes: {}
            }
        ] as any;
        const next = getNextUnvotedPolicyQuestion(withServerVoteObject, 'p1', 'active', new Set());
        expect(next?.question.id).toBe('q2');
    });
});
