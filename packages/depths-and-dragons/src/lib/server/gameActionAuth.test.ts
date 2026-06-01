import { describe, expect, it } from 'vitest';
import { requireSlotClaimAuth } from './gameActionAuth';
import type { GameRecord } from '@dnd/game-core/types';

function gameWithClaims(
    slotClaims: Record<string, string>,
    connectedSlots?: Record<string, true>,
    connectedAt?: Record<string, number>
): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [
            { slotIndex: 0, name: 'Host', color: '#f00' },
            { slotIndex: 1, name: 'Guest', color: '#00f' }
        ],
        slotClaims,
        connectedSlots,
        connectedAt,
        dnd: {
            scenarioId: 'test',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now()
    };
}

describe('requireSlotClaimAuth', () => {
    it('rejects missing claimId', () => {
        const game = gameWithClaims({ '0': 'claim-host' });
        const result = requireSlotClaimAuth(game, 0, '');
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.status).toBe(400);
    });

    it('rejects wrong claim for slot', () => {
        const game = gameWithClaims({ '0': 'claim-host' });
        const result = requireSlotClaimAuth(game, 0, 'wrong-claim');
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.status).toBe(403);
    });

    it('requires host slot when requireHost is set', () => {
        const game = gameWithClaims({ '1': 'claim-guest' }, { '1': true }, { '1': Date.now() });
        const result = requireSlotClaimAuth(game, 1, 'claim-guest', {
            requireHost: true,
            requireConnected: true
        });
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.error).toContain('host');
    });

    it('accepts connected player with matching claim', () => {
        const game = gameWithClaims({ '1': 'claim-guest' }, { '1': true }, { '1': Date.now() });
        const result = requireSlotClaimAuth(game, 1, 'claim-guest', { requireConnected: true });
        expect(result.ok).toBe(true);
    });
});
