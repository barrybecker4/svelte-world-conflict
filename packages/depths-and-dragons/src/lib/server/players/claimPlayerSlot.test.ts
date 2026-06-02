import { describe, expect, it, vi } from 'vitest';
import type { GameRecord } from '@dnd/game-core/types';
import { executeClaimPlayerSlot } from './claimPlayerSlot';
import type { GameStorage } from '../storage/GameStorage';

function baseGame(): GameRecord {
    return {
        gameId: 'dnd-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [
            { slotIndex: 0, name: 'Host', color: '#f00' },
            { slotIndex: 1, name: 'Guest', color: '#00f' }
        ],
        slotClaims: { '0': 'claim-host' },
        dnd: {
            scenarioId: 'test',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now()
    };
}

describe('executeClaimPlayerSlot', () => {
    it('returns idempotent result when already connected', async () => {
        const existing = {
            ...baseGame(),
            connectedSlots: { '0': true as const },
            connectedAt: { '0': Date.now() }
        } as GameRecord;
        const storage = {} as GameStorage;
        const result = await executeClaimPlayerSlot(storage, 'dnd-test', existing, {
            slotIndex: 0,
            claimId: 'claim-host'
        });
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.idempotent).toBe(true);
        }
    });

    it('rejects invalid claims before save', async () => {
        const existing = {
            ...baseGame(),
            connectedSlots: { '0': true as const },
            connectedAt: { '0': Date.now() }
        } as GameRecord;
        const storage = {
            saveGameWithRetry: vi.fn()
        } as unknown as GameStorage;
        const result = await executeClaimPlayerSlot(storage, 'dnd-test', existing, {
            slotIndex: 0,
            claimId: 'wrong'
        });
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.status).toBe(409);
    });
});
