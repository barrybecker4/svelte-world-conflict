import { describe, expect, it } from 'vitest';
import type { CacheStorage } from './cacheStorage';
import { createOpenGamesCacheHelpers, mutateOpenGamesListWithCas } from './openGamesCache';

type Game = { gameId: string; status: string; name: string };
type Info = { gameId: string; name: string };

function memoryStorage(initial?: Record<string, unknown>): CacheStorage & { store: Map<string, unknown> } {
    const store = new Map<string, unknown>(Object.entries(initial ?? {}));
    return {
        store,
        async get<T>(key: string) {
            return (store.has(key) ? (store.get(key) as T) : null) ?? null;
        },
        async put(key: string, value: unknown) {
            store.set(key, value);
        },
        async delete(key: string) {
            store.delete(key);
        }
    };
}

describe('mutateOpenGamesListWithCas', () => {
    it('retries when a concurrent put drops the intended game', async () => {
        const storage = memoryStorage({
            open: { games: [{ gameId: 'a', name: 'A' }], lastUpdated: 1 }
        });
        let puts = 0;

        const originalPut = storage.put.bind(storage);
        storage.put = async (key, value) => {
            puts += 1;
            if (puts === 1) {
                // Concurrent writer overwrites without our new game.
                await originalPut(key, {
                    games: [
                        { gameId: 'a', name: 'A' },
                        { gameId: 'c', name: 'C' }
                    ],
                    lastUpdated: Date.now()
                });
                return;
            }
            await originalPut(key, value);
        };

        await mutateOpenGamesListWithCas<Info>({
            storage,
            cacheKey: 'open',
            mutate(list) {
                if (!list.games.some(g => g.gameId === 'b')) {
                    list.games.push({ gameId: 'b', name: 'B' });
                }
            },
            isSatisfied(list) {
                return list.games.some(g => g.gameId === 'b');
            }
        });

        const after = await storage.get<{ games: Info[] }>('open');
        expect(after?.games.map(g => g.gameId).sort()).toEqual(['a', 'b', 'c']);
        expect(puts).toBeGreaterThan(1);
    });
});

describe('createOpenGamesCacheHelpers CAS', () => {
    it('keeps both games when two updates race', async () => {
        const helpers = createOpenGamesCacheHelpers<Game, Info>({
            cacheKey: 'open',
            createGameInfo: game => ({ gameId: game.gameId, name: game.name }),
            shouldKeepInOpenCache: game => game.status === 'PENDING'
        });

        const storage = memoryStorage();
        let gate: Promise<void> | null = null;
        let releaseGate: (() => void) | null = null;
        let getCount = 0;

        const originalGet = storage.get.bind(storage);
        storage.get = async <T>(key: string) => {
            getCount += 1;
            // First get of each racing update sees empty list; hold the second until first put finishes.
            if (getCount === 2) {
                gate = new Promise<void>(resolve => {
                    releaseGate = resolve;
                });
                await gate;
            }
            return originalGet<T>(key);
        };

        const originalPut = storage.put.bind(storage);
        storage.put = async (key, value) => {
            await originalPut(key, value);
            releaseGate?.();
            releaseGate = null;
        };

        await Promise.all([
            helpers.updateOpenGamesCache({ gameId: 'g1', status: 'PENDING', name: 'One' }, storage),
            helpers.updateOpenGamesCache({ gameId: 'g2', status: 'PENDING', name: 'Two' }, storage)
        ]);

        const list = await helpers.getOpenGamesCache(storage);
        expect(list?.games.map(g => g.gameId).sort()).toEqual(['g1', 'g2']);
    });

    it('removes a game even if a concurrent upsert rewrote the list', async () => {
        const helpers = createOpenGamesCacheHelpers<Game, Info>({
            cacheKey: 'open',
            createGameInfo: game => ({ gameId: game.gameId, name: game.name }),
            shouldKeepInOpenCache: game => game.status === 'PENDING',
            maxCasAttempts: 5
        });
        const storage = memoryStorage({
            open: {
                games: [
                    { gameId: 'keep', name: 'Keep' },
                    { gameId: 'drop', name: 'Drop' }
                ],
                lastUpdated: 1
            }
        });

        let puts = 0;
        const originalPut = storage.put.bind(storage);
        storage.put = async (key, value) => {
            puts += 1;
            if (puts === 1) {
                await originalPut(key, {
                    games: [
                        { gameId: 'keep', name: 'Keep' },
                        { gameId: 'drop', name: 'Drop' },
                        { gameId: 'extra', name: 'Extra' }
                    ],
                    lastUpdated: Date.now()
                });
                return;
            }
            await originalPut(key, value);
        };

        await helpers.removeFromOpenGamesCache('drop', storage);
        const list = await helpers.getOpenGamesCache(storage);
        expect(list?.games.map(g => g.gameId).sort()).toEqual(['extra', 'keep']);
    });
});
