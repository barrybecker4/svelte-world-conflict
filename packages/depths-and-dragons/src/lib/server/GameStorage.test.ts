import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GameStorage, VersionConflictError } from './GameStorage';
import type { GameRecord } from '$lib/game/types';

function minimalGame(gameId: string, lastUpdateAt = 1000): GameRecord {
    return {
        gameId,
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [{ slotIndex: 0, name: 'A', color: '#f00', isAI: false }],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now(),
        lastUpdateAt
    };
}

describe('GameStorage.saveGameWithRetry', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('retries after a version conflict and applies the mutation on fresh state', async () => {
        const game = minimalGame('dnd-test', 1000);
        const storage = GameStorage.create({} as App.Platform);
        let loadCount = 0;
        let saveCount = 0;

        vi.spyOn(storage, 'getGame').mockImplementation(async () => {
            loadCount++;
            return {
                ...game,
                lastUpdateAt: loadCount === 1 ? 1000 : 2000
            };
        });

        vi.spyOn(storage, 'saveGame').mockImplementation(async (_g, expected) => {
            saveCount++;
            if (saveCount === 1) {
                expect(expected).toBe(1000);
                throw new VersionConflictError('dnd-test', 'conflict');
            }
            expect(expected).toBe(2000);
        });

        const marker = { connected: false };
        const result = await storage.saveGameWithRetry('dnd-test', (g) => {
            marker.connected = true;
            if (!g.slotClaims) g.slotClaims = {};
            g.slotClaims['0'] = 'claim-1';
        });

        expect(loadCount).toBe(2);
        expect(saveCount).toBe(2);
        expect(marker.connected).toBe(true);
        expect(result.slotClaims?.['0']).toBe('claim-1');
    });
});
