import { describe, it, expect } from 'vitest';
import {
    isPolicyAlreadyResolvedError,
    parsePolicyVoteResponse,
    getNextUnvotedPolicyQuestion
} from '../policyVoteHandler';

describe('isPolicyAlreadyResolvedError', () => {
    it('returns true for "already resolved"', () => {
        expect(isPolicyAlreadyResolvedError('Question already resolved')).toBe(true);
    });

    it('returns true for "not found or already resolved"', () => {
        expect(isPolicyAlreadyResolvedError('not found or already resolved')).toBe(true);
    });

    it('returns false for other errors', () => {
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

    it('returns not_found_resolved when 404 and message contains already resolved', () => {
        const res = new Response(JSON.stringify({ error: 'not found or already resolved' }), {
            status: 404
        });
        const parsed = parsePolicyVoteResponse(res, {
            error: 'not found or already resolved'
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
});
