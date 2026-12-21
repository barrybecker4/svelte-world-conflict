import { describe, expect, it } from 'vitest';
import type { GameRecord } from '#lib/game/types.js';
import { GameStatsService } from './GameStatsService';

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
    return { env: { TIC_TAC_TOE_KV: kv } } as unknown as App.Platform;
}

function makeGame(): GameRecord {
    return {
        gameId: 'ttt-stats',
        status: 'ACTIVE',
        players: [
            { slotIndex: 0, name: 'Alice', color: '#fff', isAI: false },
            { slotIndex: 1, name: 'Bob', color: '#000', isAI: false }
        ],
        tttState: { gameId: 'ttt-stats', board: Array(9).fill(''), currentPlayer: 0, winner: null },
        createdAt: Date.now(),
        lastMoveAt: Date.now(),
        lastUpdateAt: Date.now(),
        currentPlayerSlot: 0
    };
}

describe('Tic-Tac-Toe GameStatsService', () => {
    it('records started and completed games under ttt_stats:YYYY-MM-DD', async () => {
        const stats = GameStatsService.create(setupPlatform());
        const game = makeGame();
        await stats.recordGameStarted(game);
        await stats.recordGameCompleted({ ...game, status: 'COMPLETED' });

        const today = new Date().toISOString().split('T')[0];
        const daily = await stats.getDailyStats(today);
        expect(daily?.gamesStarted).toBe(1);
        expect(daily?.completedGames).toBe(1);
        expect(daily?.startedPlayerNames).toEqual(['Alice', 'Bob']);
    });
});
