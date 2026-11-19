import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { respondToProposal, sendProposal } from '../dealApi';
import type { ProposalType, ProposalTerms } from '#lib/game/types.js';

describe('sendProposal', () => {
    const originalFetch = globalThis.fetch;

    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn());
    });

    afterEach(() => {
        vi.stubGlobal('fetch', originalFetch);
    });

    const baseParams = {
        gameId: 'g1',
        playerId: 'p1',
        fromCompanyId: 'c1',
        toPlayerId: 'p2',
        type: 'trade' as ProposalType,
        terms: {} as ProposalTerms
    };

    function validCounterProposal(): Record<string, unknown> {
        return {
            id: 'cp1',
            fromCompanyId: 'c2',
            toCompanyId: 'c1',
            type: 'trade',
            terms: {},
            status: 'pending',
            createdAt: '2030-01-01',
            expiresAt: '2030-01-08'
        };
    }

    it('returns error when response is not ok', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: false,
            status: 400,
            json: async () => ({ error: 'bad deal' })
        } as Response);

        const result = await sendProposal(baseParams);

        expect(result).toEqual({ ok: false, error: 'bad deal' });
    });

    it('returns error when JSON is invalid and response ok', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => {
                throw new SyntaxError('not json');
            }
        } as unknown as Response);

        const result = await sendProposal(baseParams);

        expect(result).toEqual({ ok: false, error: 'Invalid JSON from proposal request' });
    });

    it('returns error when JSON is invalid and response not ok', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: false,
            status: 502,
            json: async () => {
                throw new SyntaxError('not json');
            }
        } as unknown as Response);

        const result = await sendProposal(baseParams);

        expect(result).toEqual({ ok: false, error: 'proposal request (502)' });
    });

    it('accepts success payload with optional ai fields', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({
                aiResponse: 'accept',
                newProposalId: 'n1',
                counterProposal: validCounterProposal()
            })
        } as Response);

        const result = await sendProposal(baseParams);

        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.aiResponse).toBe('accept');
            expect(result.newProposalId).toBe('n1');
            expect(result.counterProposal?.id).toBe('cp1');
        }
    });

    it('accepts acquisitionImpact and playerDealEventId on AI accept', async () => {
        const acquisitionImpact = {
            targetCompanyId: 't1',
            targetCompanyName: 'Target Co',
            rows: [{ key: 'cash', label: 'Cash', previous: 1, delta: 1, next: 2 }],
            stakeRows: [],
            milestonesGained: 0,
            patentsGained: 0
        };
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({
                aiResponse: 'accept',
                acquisitionImpact,
                playerDealEventId: 'deal-event-uuid'
            })
        } as Response);

        const result = await sendProposal(baseParams);

        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.acquisitionImpact).toEqual(acquisitionImpact);
            expect(result.playerDealEventId).toBe('deal-event-uuid');
        }
    });

    it('rejects malformed acquisitionImpact', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({
                aiResponse: 'accept',
                acquisitionImpact: { targetCompanyId: 'x' }
            })
        } as Response);

        const result = await sendProposal(baseParams);

        expect(result).toEqual({ ok: false, error: 'Invalid proposal response payload' });
    });

    it('rejects invalid aiResponse', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({ aiResponse: 'maybe' })
        } as Response);

        const result = await sendProposal(baseParams);

        expect(result).toEqual({ ok: false, error: 'Invalid proposal response payload' });
    });

    it('rejects counterProposal with wrong shape', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({
                aiResponse: 'counter',
                counterProposal: { id: 'x' }
            })
        } as Response);

        const result = await sendProposal(baseParams);

        expect(result).toEqual({ ok: false, error: 'Invalid proposal response payload' });
    });

    it('rejects success status with error field', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({ error: 'unexpected' })
        } as Response);

        const result = await sendProposal(baseParams);

        expect(result).toEqual({ ok: false, error: 'Invalid proposal response payload' });
    });

    it('accepts human create payload with only proposal', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({
                proposal: {
                    id: 'p1',
                    fromCompanyId: 'c1',
                    toCompanyId: 'c2',
                    type: 'trade',
                    terms: {},
                    status: 'pending',
                    createdAt: '2030-01-01',
                    expiresAt: '2030-01-08'
                }
            })
        } as Response);

        const result = await sendProposal(baseParams);

        expect(result).toEqual({ ok: true, aiResponse: undefined, newProposalId: undefined });
    });
});

describe('respondToProposal', () => {
    const originalFetch = globalThis.fetch;

    beforeEach(() => {
        vi.stubGlobal('fetch', vi.fn());
    });

    afterEach(() => {
        vi.stubGlobal('fetch', originalFetch);
    });

    const params = {
        gameId: 'g1',
        playerId: 'p1',
        proposalId: 'pr1',
        response: 'accept' as const
    };

    it('returns ok when body is success: true', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({ success: true })
        } as Response);

        await expect(respondToProposal(params)).resolves.toEqual({ ok: true });
    });

    it('returns error when ok but missing success', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({ success: false })
        } as Response);

        const result = await respondToProposal(params);

        expect(result).toEqual({ ok: false, error: 'Invalid proposal response payload' });
    });

    it('returns error when newProposalId has wrong type', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: true,
            status: 200,
            json: async () => ({ success: true, newProposalId: 99 })
        } as Response);

        const result = await respondToProposal(params);

        expect(result).toEqual({ ok: false, error: 'Invalid proposal response payload' });
    });

    it('returns error when response not ok', async () => {
        vi.mocked(fetch).mockResolvedValueOnce({
            ok: false,
            status: 400,
            json: async () => ({ error: 'nope' })
        } as Response);

        const result = await respondToProposal(params);

        expect(result).toEqual({ ok: false, error: 'nope' });
    });
});
