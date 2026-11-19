import { describe, it, expect, vi } from 'vitest';
import type { GameRecord } from '#lib/game/types.js';
import type { KVStorageAdapter } from 'multiplayer-framework/server';
import { OPEN_GAMES_KEY, getOpenGamesCache, removeFromOpenGamesCache, updateOpenGamesCache } from '../OpenGamesCache';

vi.mock('multiplayer-framework/shared', () => ({
    logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() }
}));

function mockKv(): KVStorageAdapter {
    const data = new Map<string, unknown>();
    return {
        async get<T>(key: string) {
            return (data.get(key) ?? null) as T | null;
        },
        async put(key: string, value: unknown) {
            data.set(key, value);
        },
        async delete(_key: string) {
            /* not used */
        },
        async list() {
            return { keys: [] };
        }
    } as unknown as KVStorageAdapter;
}

function pendingWithSlots(
    gameId: string,
    slots: Array<{ slotIndex: number; type: 'Open' | 'AI' }>,
    players: GameRecord['players']
): GameRecord {
    return {
        gameId,
        status: 'PENDING',
        players,
        createdAt: 1,
        lastUpdateAt: 1,
        gameState: null,
        pendingConfiguration: { playerSlots: slots } as never
    } as GameRecord;
}

describe('OpenGamesCache', () => {
    it('adds a PENDING game when an Open slot is still free', async () => {
        const storage = mockKv();
        const game = pendingWithSlots(
            'g-open',
            [
                { slotIndex: 0, type: 'Open' },
                { slotIndex: 1, type: 'Open' }
            ],
            [{ playerId: 'p0', slotIndex: 0, isAI: false, joinedAt: 1 } as never]
        );
        await updateOpenGamesCache(game, storage);
        const list = await getOpenGamesCache(storage);
        expect(list?.games.some(g => g.gameId === 'g-open')).toBe(true);
    });

    it('removes from cache when no Open slots remain', async () => {
        const storage = mockKv();
        await storage.put(OPEN_GAMES_KEY, {
            games: [{ gameId: 'g-full', status: 'PENDING', playerCount: 1, maxPlayers: 1, createdAt: 1 }],
            lastUpdated: 1
        });
        const game = pendingWithSlots(
            'g-full',
            [{ slotIndex: 0, type: 'Open' }],
            [{ playerId: 'p0', slotIndex: 0, isAI: false, joinedAt: 1 } as never]
        );
        await updateOpenGamesCache(game, storage);
        const list = await getOpenGamesCache(storage);
        expect(list?.games.some(g => g.gameId === 'g-full')).toBe(false);
    });

    it('does nothing for non-PENDING games', async () => {
        const storage = mockKv();
        await updateOpenGamesCache(
            {
                gameId: 'active',
                status: 'ACTIVE',
                players: [],
                createdAt: 1,
                lastUpdateAt: 1,
                gameState: null
            } as GameRecord,
            storage
        );
        expect(await getOpenGamesCache(storage)).toBeNull();
    });

    it('removeFromOpenGamesCache drops the game id', async () => {
        const storage = mockKv();
        await storage.put(OPEN_GAMES_KEY, {
            games: [
                { gameId: 'a', status: 'PENDING', playerCount: 0, maxPlayers: 4, createdAt: 1 },
                { gameId: 'b', status: 'PENDING', playerCount: 0, maxPlayers: 4, createdAt: 2 }
            ],
            lastUpdated: 1
        });
        await removeFromOpenGamesCache('a', storage);
        const list = await getOpenGamesCache(storage);
        expect(list?.games.map(g => g.gameId)).toEqual(['b']);
    });
});
