import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { GameRecord } from '$lib/game/types';
import { ABANDONED_RETENTION_MS, PAUSED_RETENTION_MS } from '$lib/game/constants';

const { mockKV, remoteDelete, sessionDelete } = vi.hoisted(() => ({
    mockKV: new Map<string, unknown>(),
    remoteDelete: vi.fn(),
    sessionDelete: vi.fn()
}));

vi.mock('./WebSocketWorkerGameRecordStore', () => ({
    WebSocketWorkerGameRecordStore: vi.fn().mockImplementation(() => ({
        loadGame: vi.fn().mockResolvedValue(null),
        saveGame: vi.fn(),
        deleteGame: remoteDelete
    }))
}));

vi.mock('./SessionWorkerCleanup', () => ({
    SessionWorkerCleanup: {
        deleteGameArtifacts: sessionDelete
    }
}));

vi.mock('./storage/GameStatsService', () => ({
    GameStatsService: {
        create: () => ({
            recordGameAbandoned: vi.fn(),
            recordGameSession: vi.fn(),
            recordGameCompleted: vi.fn()
        })
    }
}));

vi.mock('./KVStorage', () => ({
    KVStorage: vi.fn().mockImplementation(() => ({
        get: vi.fn(async (key: string) => mockKV.get(key) ?? null),
        put: vi.fn(async (key: string, value: unknown) => {
            mockKV.set(key, value);
        }),
        delete: vi.fn(async (key: string) => {
            mockKV.delete(key);
        }),
        list: vi.fn(async () => ({ keys: [] })),
        listAllKeys: vi.fn(async (prefix: string) =>
            [...mockKV.keys()].filter((k) => k.startsWith(prefix))
        )
    }))
}));

vi.mock('multiplayer-framework/shared', () => ({
    logger: { debug: vi.fn(), info: vi.fn(), warn: vi.fn(), error: vi.fn() }
}));

import { GameStorage, GAME_PREFIX } from './GameStorage';

const platform = { env: {} } as App.Platform;

function minimalGame(
    gameId: string,
    overrides: Partial<GameRecord> & Pick<GameRecord, 'status'>,
    lastUpdateAt = Date.now()
): GameRecord {
    const now = Date.now();
    return {
        gameId,
        hostSlotIndex: 0,
        maxPlayers: 4,
        players: [{ slotIndex: 0, name: 'A', color: '#f00', isAI: false }],
        dnd: {
            scenarioId: 'sunless-citadel',
            sheets: {},
            log: { compressedSummary: '', recentEvents: [] },
            chatTail: []
        },
        createdAt: now,
        lastUpdateAt,
        ...overrides
    };
}

describe('GameStorage retention', () => {
    beforeEach(() => {
        mockKV.clear();
        remoteDelete.mockReset();
        sessionDelete.mockReset();
    });

    it('deleteGame removes KV and calls remote and session cleanup', async () => {
        const game = minimalGame('dnd-deadbeef', { status: 'ACTIVE' });
        mockKV.set(`${GAME_PREFIX}${game.gameId}`, game);

        const storage = GameStorage.create(platform);
        await storage.deleteGame(game.gameId, game);

        expect(mockKV.has(`${GAME_PREFIX}${game.gameId}`)).toBe(false);
        expect(remoteDelete).toHaveBeenCalledWith(game.gameId);
        expect(sessionDelete).toHaveBeenCalledWith(game.gameId, platform);
    });

    it('getGame returns null and deletes expired ACTIVE game', async () => {
        const now = Date.now();
        const game = minimalGame(
            'dnd-deadbeef',
            { status: 'ACTIVE' },
            now - 2 * ABANDONED_RETENTION_MS
        );
        game.createdAt = now - 2 * ABANDONED_RETENTION_MS;
        mockKV.set(`${GAME_PREFIX}${game.gameId}`, game);

        const storage = GameStorage.create(platform);
        const loaded = await storage.getGame(game.gameId);

        expect(loaded).toBeNull();
        expect(mockKV.has(`${GAME_PREFIX}${game.gameId}`)).toBe(false);
    });

    it('pruneExpiredGames dryRun does not delete', async () => {
        const now = Date.now();
        const game = minimalGame(
            'dnd-deadbeef',
            { status: 'PAUSED' },
            now - 20 * 24 * 60 * 60 * 1000
        );
        game.createdAt = now - 20 * 24 * 60 * 60 * 1000;
        mockKV.set(`${GAME_PREFIX}${game.gameId}`, game);

        const storage = GameStorage.create(platform);
        const result = await storage.pruneExpiredGames({ dryRun: true });

        expect(result.deleted).toBe(1);
        expect(result.deletedGameIds).toContain(game.gameId);
        expect(mockKV.has(`${GAME_PREFIX}${game.gameId}`)).toBe(true);
        expect(remoteDelete).not.toHaveBeenCalled();
    });

    it('pruneExpiredGames deletes expired PAUSED after 14 days', async () => {
        const now = Date.now();
        const game = minimalGame(
            'dnd-deadbeef',
            { status: 'PAUSED' },
            now - PAUSED_RETENTION_MS - 1000
        );
        game.createdAt = now - PAUSED_RETENTION_MS - 1000;
        mockKV.set(`${GAME_PREFIX}${game.gameId}`, game);

        const storage = GameStorage.create(platform);
        const result = await storage.pruneExpiredGames();

        expect(result.deleted).toBe(1);
        expect(mockKV.has(`${GAME_PREFIX}${game.gameId}`)).toBe(false);
    });

    it('pruneExpiredGames keeps recent PENDING lobby', async () => {
        const game = minimalGame('dnd-deadbeef', { status: 'PENDING' }, Date.now() - 60 * 60 * 1000);
        mockKV.set(`${GAME_PREFIX}${game.gameId}`, game);

        const storage = GameStorage.create(platform);
        const result = await storage.pruneExpiredGames();

        expect(result.deleted).toBe(0);
        expect(mockKV.has(`${GAME_PREFIX}${game.gameId}`)).toBe(true);
    });
});
