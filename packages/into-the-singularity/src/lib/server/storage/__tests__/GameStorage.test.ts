import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GameStorage } from '../GameStorage';
import { toStoredGameRecord } from '../gameRecordSerialization';
import type { GameRecord } from '#lib/game/types.js';

vi.mock('multiplayer-framework/shared', async importOriginal => ({
    ...(await importOriginal<typeof import('multiplayer-framework/shared')>()),
    createRoomCodeRegistry: () => ({
        assign: vi.fn().mockResolvedValue('ABCD'),
        release: vi.fn().mockResolvedValue(undefined)
    }),
    logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() }
}));

const createMockRemoteStore = () => ({
    loadGame: vi.fn().mockResolvedValue(null),
    loadGameMeta: vi.fn().mockResolvedValue(null),
    saveGame: vi.fn().mockResolvedValue({ lastUpdateAt: Date.now() }),
    deleteGame: vi.fn().mockResolvedValue(undefined),
    loadLobbyRegistry: vi.fn().mockResolvedValue({ gameIds: [] }),
    addToLobbyRegistry: vi.fn().mockResolvedValue(undefined),
    removeFromLobbyRegistry: vi.fn().mockResolvedValue(undefined)
});

vi.mock('../WebSocketWorkerGameRecordStore', () => ({
    WebSocketWorkerGameRecordStore: vi.fn().mockImplementation(function (
        this: ReturnType<typeof createMockRemoteStore>
    ) {
        Object.assign(this, createMockRemoteStore());
    })
}));

vi.mock('../OpenGamesCache', () => ({
    updateOpenGamesCache: vi.fn().mockResolvedValue(undefined),
    removeFromOpenGamesCache: vi.fn().mockResolvedValue(undefined),
    getOpenGamesCache: vi.fn().mockResolvedValue(null)
}));

function createMockStorage(): KVStorageAdapterLike {
    const data = new Map<string, unknown>();
    return {
        async get<T>(key: string) {
            return (data.get(key) ?? null) as T | null;
        },
        async put(key: string, value: unknown) {
            data.set(key, value);
        },
        async delete(key: string) {
            data.delete(key);
        },
        async list(_prefix: string) {
            const keys: { name: string }[] = [];
            for (const k of data.keys()) keys.push({ name: k });
            return { keys };
        },
        _data: data
    };
}

interface KVStorageAdapterLike {
    get<T>(key: string): Promise<T | null>;
    put(key: string, value: unknown): Promise<void>;
    delete(key: string): Promise<void>;
    list(prefix: string): Promise<{ keys: { name: string }[] }>;
    _data?: Map<string, unknown>;
}

describe('GameStorage', () => {
    let storage: KVStorageAdapterLike;
    let gameStorage: GameStorage;

    beforeEach(() => {
        storage = createMockStorage();
        gameStorage = new GameStorage(storage as never);
    });

    describe('getGame', () => {
        it('returns null when remote and KV have no record', async () => {
            const result = await gameStorage.getGame('missing');
            expect(result).toBeNull();
        });

        it('returns hydrated record from KV when remote returns null', async () => {
            const game: GameRecord = {
                gameId: 'g1',
                status: 'PENDING',
                players: [],
                createdAt: 100,
                lastUpdateAt: 200,
                gameState: null
            };
            const stored = toStoredGameRecord(game);
            await storage.put('its_game:g1', stored);
            const result = await gameStorage.getGame('g1');
            expect(result).not.toBeNull();
            expect(result?.gameId).toBe('g1');
            expect(result?.status).toBe('PENDING');
        });
    });

    describe('saveGame', () => {
        it('writes PENDING game to KV and updates open games cache', async () => {
            const { updateOpenGamesCache } = await import('../OpenGamesCache');
            const game: GameRecord = {
                gameId: 'g1',
                status: 'PENDING',
                players: [],
                createdAt: 100,
                lastUpdateAt: 200,
                gameState: null,
                pendingConfiguration: { playerSlots: [{ slotIndex: 0, type: 'Open' }] } as never
            } as GameRecord;
            await gameStorage.saveGame(game);
            const inKv = await storage.get('its_game:g1');
            expect(inKv).toMatchObject({ gameId: 'g1', roomCode: 'ABCD' });
            expect((await gameStorage.getGame('g1'))?.roomCode).toBe('ABCD');
            expect(updateOpenGamesCache).toHaveBeenCalledWith(game, expect.anything());
        });

        it('saves ACTIVE game to remote store and mirrors latest snapshot to KV', async () => {
            const remoteStore = (gameStorage as any).remoteContext.remoteStore;
            const game: GameRecord = {
                gameId: 'active-1',
                status: 'ACTIVE',
                players: [],
                createdAt: 100,
                lastUpdateAt: 200,
                gameState: null
            };
            await storage.put('its_game:active-1', { stale: true } as never);
            await gameStorage.saveGame(game, 200);
            expect(remoteStore.saveGame).toHaveBeenCalled();
            const mirrored = await storage.get('its_game:active-1');
            expect(mirrored).not.toBeNull();
            expect((mirrored as { stale?: boolean }).stale).toBeUndefined();
            expect((mirrored as { gameId?: string }).gameId).toBe('active-1');
        });

        it('saves COMPLETED game to KV and deletes remote game', async () => {
            const remoteStore = (gameStorage as any).remoteContext.remoteStore;
            remoteStore.loadGame.mockResolvedValue({
                gameId: 'done-1',
                status: 'ACTIVE',
                players: [],
                createdAt: 100,
                lastUpdateAt: 100,
                gameState: null
            });
            const game: GameRecord = {
                gameId: 'done-1',
                status: 'COMPLETED',
                players: [],
                createdAt: 100,
                lastUpdateAt: 200,
                gameState: null
            };
            await gameStorage.saveGame(game);
            expect(remoteStore.deleteGame).toHaveBeenCalledWith('done-1');
            const inKv = await storage.get('its_game:done-1');
            expect(inKv).not.toBeNull();
        });
    });

    describe('listOpenGames', () => {
        it('merges DO registry, cache, and KV list without duplicates', async () => {
            const { getOpenGamesCache } = await import('../OpenGamesCache');
            vi.mocked(getOpenGamesCache).mockResolvedValue({
                lastUpdated: 999,
                games: [{ gameId: 'cache-1', roomCode: 'ABCD', createdAt: 30, players: [] }]
            } as any);
            const remoteStore = (gameStorage as any).remoteContext.remoteStore;
            remoteStore.loadLobbyRegistry.mockResolvedValue({ gameIds: ['do-1'] });
            remoteStore.loadGame.mockImplementation(async (gameId: string) => ({
                gameId,
                status: 'PENDING',
                players: [],
                createdAt: gameId === 'do-1' ? 50 : 10,
                lastUpdateAt: 1,
                gameState: null
            }));
            await storage.put(
                'its_game:kv-1',
                toStoredGameRecord({
                    gameId: 'kv-1',
                    status: 'PENDING',
                    players: [],
                    createdAt: 40,
                    lastUpdateAt: 100,
                    gameState: null
                } as GameRecord)
            );

            const result = await gameStorage.listOpenGames();
            expect(result.map(g => g.gameId)).toEqual(['do-1', 'kv-1', 'cache-1']);
            expect(result[2].roomCode).toBe('ABCD');
        });
    });
});
