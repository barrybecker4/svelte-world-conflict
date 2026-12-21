import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WorkerGameRecordStore } from 'multiplayer-framework/shared';
import { createInitialState } from '#lib/game/logic.js';
import type { GameRecord } from '#lib/game/types.js';
import { GameStorage, roomCodes } from './GameStorage';
import { GameStatsService } from './storage/GameStatsService';

function setupPlatform(): App.Platform {
    const records = new Map<string, string>();
    const kv = {
        get: async (key: string) => records.get(key) ?? null,
        put: async (key: string, value: string) => {
            records.set(key, value);
        },
        delete: async (key: string) => {
            records.delete(key);
        }
    };
    return { env: { Q_DAY_KV: kv } } as unknown as App.Platform;
}

function pendingGame(): GameRecord {
    const now = Date.now();
    return {
        gameId: 'qd-storage-stats',
        status: 'PENDING',
        hostSlotIndex: 0,
        players: [
            { slotIndex: 0, name: 'Alice', color: '#0d9488', isAI: false },
            { slotIndex: 1, name: '', color: '#2563eb', isAI: false }
        ],
        qDayState: createInitialState('qd-storage-stats', 1),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        currentPlayerSlot: 0
    };
}

describe('Q-Day GameStorage daily stats', () => {
    beforeEach(() => {
        vi.spyOn(WorkerGameRecordStore.prototype, 'loadGame').mockResolvedValue(null);
        vi.spyOn(WorkerGameRecordStore.prototype, 'saveGame').mockImplementation(async (_, game) => game);
        vi.spyOn(WorkerGameRecordStore.prototype, 'deleteGame').mockResolvedValue(undefined);
        vi.spyOn(roomCodes, 'assign').mockResolvedValue('ABCD');
        vi.spyOn(roomCodes, 'release').mockResolvedValue(undefined);
    });

    afterEach(() => vi.restoreAllMocks());

    it('records a start when a pending lobby becomes active', async () => {
        const platform = setupPlatform();
        const storage = GameStorage.create(platform);
        const game = pendingGame();
        await storage.saveGame(game);

        game.players[1].name = 'Bob';
        game.status = 'ACTIVE';
        await storage.saveGame(game);
        await storage.saveGame(game);

        const today = new Date().toISOString().split('T')[0];
        const daily = await GameStatsService.create(platform).getDailyStats(today);
        expect(daily?.gamesStarted).toBe(1);
        expect(daily?.startedPlayerNames).toEqual(['Alice', 'Bob']);
    });

    it('records a completion once when an active game finishes', async () => {
        const platform = setupPlatform();
        const storage = GameStorage.create(platform);
        const game = pendingGame();
        game.players[1].name = 'Bob';
        game.status = 'ACTIVE';
        await storage.saveGame(game);

        game.status = 'COMPLETED';
        await storage.saveGame(game);
        await storage.saveGame(game);

        const today = new Date().toISOString().split('T')[0];
        const daily = await GameStatsService.create(platform).getDailyStats(today);
        expect(daily?.gamesStarted).toBe(1);
        expect(daily?.completedGames).toBe(1);
    });

    it('records abandonment when an unfinished game is deleted', async () => {
        const platform = setupPlatform();
        const storage = GameStorage.create(platform);
        await storage.saveGame(pendingGame());
        await storage.deleteGame('qd-storage-stats');

        const today = new Date().toISOString().split('T')[0];
        const daily = await GameStatsService.create(platform).getDailyStats(today);
        expect(daily?.incompleteGames).toBe(1);
        expect(daily?.gamesStarted ?? 0).toBe(0);
    });
});
