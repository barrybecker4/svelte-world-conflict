import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GameStorage, type GameRecord } from './GameStorage';
import { OPEN_GAMES_KEY, createGameInfo } from './OpenGamesCache';
import { createPlayer } from '#lib/server/api-utils.js';

vi.mock('#lib/server/storage/gameStatsAfterSave.js', () => ({
    recordGameStatsAfterSave: vi.fn(async () => undefined)
}));

vi.mock('multiplayer-framework/shared', async importOriginal => {
    const actual = await importOriginal<typeof import('multiplayer-framework/shared')>();
    return {
        ...actual,
        createWorkerGameRecordStore: () => ({
            loadGame: async () => null,
            saveGame: async (_id: string, game: GameRecord) => game,
            deleteGame: async () => undefined
        })
    };
});

vi.mock('#lib/server/room/TankBattleRoomClient.js', () => ({
    TankBattleRoomClient: {
        create: () => ({
            start: async () => undefined,
            tryStart: async () => true,
            loadGame: async () => null,
            stop: async () => undefined,
            resign: async () => undefined
        })
    }
}));

function createMemoryKv() {
    const map = new Map<string, string>();
    return {
        get: async (key: string) => map.get(key) ?? null,
        put: async (key: string, value: string) => {
            map.set(key, value);
        },
        delete: async (key: string) => {
            map.delete(key);
        },
        list: async (options?: { prefix?: string }) => ({
            keys: [...map.keys()]
                .filter(name => !options?.prefix || name.startsWith(options.prefix))
                .map(name => ({ name }))
        }),
        _map: map
    };
}

function makePendingRecord(gameId: string, players = [createPlayer('Host', 0, false)]): GameRecord {
    return {
        gameId,
        status: 'PENDING',
        players,
        createdAt: Date.now(),
        lastUpdateAt: Date.now(),
        gameType: 'MULTIPLAYER',
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: players.length > 0 ? 'Set' : 'Open', name: players[0]?.name },
                { slotIndex: 1, type: 'Open' },
                { slotIndex: 2, type: 'Open' }
            ],
            settings: { mapId: 'arena-classic' }
        }
    };
}

describe('GameStorage.getOpenGames', () => {
    let kv: ReturnType<typeof createMemoryKv>;
    let storage: GameStorage;

    beforeEach(() => {
        kv = createMemoryKv();
        storage = GameStorage.create({ env: { TANK_BATTLE_KV: kv } } as unknown as App.Platform);
    });

    it('omits a cached PENDING row when KV already has ACTIVE, even inside the grace window', async () => {
        const gameId = 'tb-started';
        const pending = makePendingRecord(gameId);
        const active: GameRecord = {
            ...pending,
            status: 'ACTIVE',
            pendingConfiguration: undefined,
            playMode: 'room'
        };

        await kv.put(`tb_game:${gameId}`, JSON.stringify(active));
        await kv.put(
            OPEN_GAMES_KEY,
            JSON.stringify({
                games: [createGameInfo(pending)],
                lastUpdated: Date.now()
            })
        );

        const open = await storage.getOpenGames();
        expect(open.map(g => g.gameId)).not.toContain(gameId);
    });

    it('omits a 0-human PENDING row from the open list', async () => {
        const abandoned = makePendingRecord('tb-empty', []);
        await kv.put(`tb_game:${abandoned.gameId}`, JSON.stringify(abandoned));
        await kv.put(
            OPEN_GAMES_KEY,
            JSON.stringify({
                games: [createGameInfo(abandoned)],
                lastUpdated: Date.now()
            })
        );

        const open = await storage.getOpenGames();
        expect(open).toHaveLength(0);
    });

    it('returns a joinable PENDING lobby from cache when KV matches', async () => {
        const pending = makePendingRecord('tb-open');
        await kv.put(`tb_game:${pending.gameId}`, JSON.stringify(pending));
        await kv.put(
            OPEN_GAMES_KEY,
            JSON.stringify({
                games: [createGameInfo(pending)],
                lastUpdated: Date.now()
            })
        );

        const open = await storage.getOpenGames();
        expect(open.map(g => g.gameId)).toEqual(['tb-open']);
    });
});
