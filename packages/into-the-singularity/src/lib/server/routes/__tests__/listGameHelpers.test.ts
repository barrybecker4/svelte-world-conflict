import { describe, it, expect, vi, beforeEach } from 'vitest';
import { STALE_GAME_TIMEOUT_MS } from '#lib/game/constants/index.js';
import { filterGamesByStaleness, mapGameToListEntry, cleanupOldGames } from '../listGameHelpers';
import type { GameRecord } from '#lib/game/types.js';

function minimalGameRecord(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'its-1',
        status: 'PENDING',
        players: [],
        gameState: null,
        createdAt: 0,
        lastUpdateAt: 0,
        ...overrides
    };
}

describe('filterGamesByStaleness', () => {
    it('keeps games within stale window when keepValid is true', () => {
        const now = 1000;
        const recentCreatedAt = now - 1000;
        const games = [minimalGameRecord({ gameId: 'a', createdAt: recentCreatedAt })];
        const result = filterGamesByStaleness(games, now, true);
        expect(result).toHaveLength(1);
        expect(result[0].gameId).toBe('a');
    });

    it('excludes games past stale window when keepValid is true', () => {
        const now = 1000;
        const oldCreatedAt = now - STALE_GAME_TIMEOUT_MS - 1;
        const games = [minimalGameRecord({ gameId: 'a', createdAt: oldCreatedAt })];
        const result = filterGamesByStaleness(games, now, true);
        expect(result).toHaveLength(0);
    });

    it('returns expired games when keepValid is false', () => {
        const now = 1000;
        const oldCreatedAt = now - STALE_GAME_TIMEOUT_MS - 1;
        const games = [minimalGameRecord({ gameId: 'a', createdAt: oldCreatedAt })];
        const result = filterGamesByStaleness(games, now, false);
        expect(result).toHaveLength(1);
        expect(result[0].gameId).toBe('a');
    });

    it('excludes recent games when keepValid is false', () => {
        const now = 1000;
        const recentCreatedAt = now - 1000;
        const games = [minimalGameRecord({ gameId: 'a', createdAt: recentCreatedAt })];
        const result = filterGamesByStaleness(games, now, false);
        expect(result).toHaveLength(0);
    });

    it('excludes games at exact stale boundary when keepValid is true', () => {
        const now = 1_000_000;
        const createdAt = now - STALE_GAME_TIMEOUT_MS;
        const games = [minimalGameRecord({ gameId: 'boundary', createdAt })];
        expect(filterGamesByStaleness(games, now, true)).toHaveLength(0);
    });

    it('keeps games one ms inside stale window when keepValid is true', () => {
        const now = 1_000_000;
        const createdAt = now - STALE_GAME_TIMEOUT_MS + 1;
        const games = [minimalGameRecord({ gameId: 'inside', createdAt })];
        expect(filterGamesByStaleness(games, now, true)).toHaveLength(1);
    });
});

describe('mapGameToListEntry', () => {
    it('maps game to list entry with default maxPlayers when no config or slots', () => {
        const game = minimalGameRecord({
            gameId: 'its-1',
            roomCode: 'ABCD',
            status: 'PENDING',
            players: [{ playerId: 'p1', name: 'A', isAI: false, joinedAt: 0 }]
        });
        const entry = mapGameToListEntry(game);
        expect(entry.gameId).toBe('its-1');
        expect(entry.roomCode).toBe('ABCD');
        expect(entry.status).toBe('PENDING');
        expect(entry.playerCount).toBe(1);
        expect(entry.maxPlayers).toBe(20);
        expect(entry.createdAt).toBe(0);
        expect(entry.pendingConfiguration).toBeUndefined();
        expect(entry.players).toHaveLength(1);
    });

    it('uses config.maxPlayers when set', () => {
        const game = minimalGameRecord({
            gameState: { config: { maxPlayers: 6 } } as GameRecord['gameState']
        });
        const entry = mapGameToListEntry(game);
        expect(entry.maxPlayers).toBe(6);
    });

    it('uses pendingConfiguration.playerSlots length when set', () => {
        const game = minimalGameRecord({
            pendingConfiguration: {
                playerSlots: [{ slotIndex: 0 }, { slotIndex: 1 }, { slotIndex: 2 }]
            } as GameRecord['pendingConfiguration']
        });
        const entry = mapGameToListEntry(game);
        expect(entry.maxPlayers).toBe(3);
    });
});

describe('cleanupOldGames', () => {
    it('calls deleteGame for each expired game', async () => {
        const deleteGame = vi.fn().mockResolvedValue(undefined);
        const storage = { deleteGame } as unknown as import('#lib/server/storage/GameStorage.js').GameStorage;
        const games = [minimalGameRecord({ gameId: 'its-1' }), minimalGameRecord({ gameId: 'its-2' })];
        await cleanupOldGames(games, storage);
        expect(deleteGame).toHaveBeenCalledWith('its-1');
        expect(deleteGame).toHaveBeenCalledWith('its-2');
    });

    it('propagates first deleteGame failure', async () => {
        const deleteGame = vi.fn().mockRejectedValue(new Error('storage down'));
        const storage = { deleteGame } as unknown as import('#lib/server/storage/GameStorage.js').GameStorage;
        const games = [minimalGameRecord({ gameId: 'its-1' }), minimalGameRecord({ gameId: 'its-2' })];
        await expect(cleanupOldGames(games, storage)).rejects.toThrow('storage down');
        expect(deleteGame).toHaveBeenCalledTimes(1);
        expect(deleteGame).toHaveBeenCalledWith('its-1');
    });
});
