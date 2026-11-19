import { describe, expect, it } from 'vitest';
import { resolvePendingCounterProposal, getCounterTermsPayload, nextStepAfterSendSuccess } from '../dealModalActions';
import type { Proposal } from '#lib/game/types.js';

describe('resolvePendingCounterProposal', () => {
    it('returns counter from result payload', () => {
        const p = { id: 'c1' } as Proposal;
        const r = resolvePendingCounterProposal({ ok: true, aiResponse: 'counter', counterProposal: p }, undefined);
        expect(r).toBe(p);
    });

    it('falls back to map by newProposalId', () => {
        const p = { id: 'n1' } as Proposal;
        const map = new Map([['n1', p]]);
        const r = resolvePendingCounterProposal({ ok: true, aiResponse: 'counter', newProposalId: 'n1' }, map);
        expect(r).toBe(p);
    });

    it('returns null for accept', () => {
        expect(resolvePendingCounterProposal({ ok: true, aiResponse: 'accept' }, undefined)).toBeNull();
    });
});

describe('getCounterTermsPayload', () => {
    it('returns empty when not counter', () => {
        expect(getCounterTermsPayload('accept', { licenseFee: 1 })).toEqual({});
    });

    it('includes counter terms when counter and non-empty', () => {
        expect(getCounterTermsPayload('counter', { licenseFee: 5 })).toEqual({
            counterTerms: { licenseFee: 5 }
        });
    });
});

describe('nextStepAfterSendSuccess', () => {
    it('closes when no ai response', () => {
        expect(nextStepAfterSendSuccess({ ok: true })).toBe('closed');
    });

    it('ai outcome when response set', () => {
        expect(nextStepAfterSendSuccess({ ok: true, aiResponse: 'decline' })).toBe('aiOutcome');
    });
});
