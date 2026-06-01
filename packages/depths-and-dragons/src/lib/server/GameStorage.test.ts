import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GameStorage, VersionConflictError } from './GameStorage';
import type { GameRecord } from '@dnd/game-core/types';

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

describe('GameStorage.saveGame ACTIVE ordering', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('does not write KV when remote reports a version conflict', async () => {
        const game = minimalGame('dnd-kv-order', 1000);
        const storage = GameStorage.create({} as App.Platform);
        const kvStore = (storage as unknown as { kv: { put: ReturnType<typeof vi.fn> } }).kv;
        const remoteStore = (
            storage as unknown as { remote: { saveGame: ReturnType<typeof vi.fn> } }
        ).remote;

        vi.spyOn(storage as unknown as { fetchGame: () => Promise<GameRecord | null> }, 'fetchGame').mockResolvedValue(
            game
        );
        vi.spyOn(kvStore, 'put').mockResolvedValue(undefined);
        vi.spyOn(remoteStore, 'saveGame').mockRejectedValue(
            Object.assign(new Error('Version conflict'), { name: 'RemoteVersionConflict' })
        );
        vi.spyOn(storage as unknown as { syncOpenGamesList: () => Promise<void> }, 'syncOpenGamesList').mockResolvedValue();
        vi.spyOn(
            storage as unknown as { recordStatsAfterSave: () => Promise<void> },
            'recordStatsAfterSave'
        ).mockResolvedValue();

        await expect(storage.saveGame(game, 1000)).rejects.toBeInstanceOf(VersionConflictError);
        expect(kvStore.put).not.toHaveBeenCalled();
    });
});
