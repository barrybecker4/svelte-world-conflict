import { describe, it, expect, vi } from 'vitest';
import { GameStorage } from './GameStorage';
import type { GameRecord } from '@dnd/game-core/types';

function record(status: GameRecord['status'], lastUpdateAt: number): GameRecord {
    return {
        gameId: 'dnd-test-merge',
        status,
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [
            { slotIndex: 0, name: 'Host', color: '#f00' },
            { slotIndex: 1, name: 'Guest', color: '#00f' }
        ],
        dnd: {
            scenarioId: 'test',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: Date.now(),
        lastUpdateAt
    };
}

describe('GameStorage.fetchGame merge', () => {
    it('prefers the newer snapshot when remote and KV disagree', async () => {
        const now = Date.now();
        const storage = GameStorage.create({ env: { DND_KV: {} } } as App.Platform);
        const remoteStore = (
            storage as unknown as { remote: { loadGame: (id: string) => Promise<GameRecord | null> } }
        ).remote;
        const kvStore = (storage as unknown as { kv: { get: <T>(key: string) => Promise<T | null> } }).kv;

        vi.spyOn(remoteStore, 'loadGame').mockResolvedValue(record('PENDING', now - 1000));
        vi.spyOn(kvStore, 'get').mockResolvedValue(record('ACTIVE', now));
        vi.spyOn(storage, 'deleteGame').mockResolvedValue(true);

        const game = await storage.getGame('dnd-test-merge');
        expect(game?.status).toBe('ACTIVE');
        expect(game?.lastUpdateAt).toBe(now);
    });
});
