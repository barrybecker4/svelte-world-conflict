import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GameStorage } from './GameStorage';
import { createNewGameRecord } from '$lib/game/initialState';
import { activateGameFromLobby } from '$lib/game/startFromLobby';
import { PLAYER_COLORS } from '$lib/game/constants';
import type { GameRecord } from '$lib/game/types';

const GAME_PREFIX = 'boggle_game:';

function pendingGame(id: string, host: string, maxPlayers = 3): GameRecord {
    return createNewGameRecord(id, host, maxPlayers, PLAYER_COLORS, 180_000);
}

describe('GameStorage.getOpenGames', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('lists PENDING games with open seats from individual game records', async () => {
        const gameA = pendingGame('boggle-aaa', 'Alice');
        const gameB = pendingGame('boggle-bbb', 'Bob');
        const storage = GameStorage.create({ env: { BOGGLE_KV: {} } } as App.Platform);
        const kv = (
            storage as unknown as {
                kv: {
                    list: (prefix?: string) => Promise<{ keys: Array<{ name: string }> }>;
                    get: <T>(key: string) => Promise<T | null>;
                };
            }
        ).kv;

        vi.spyOn(kv, 'list').mockResolvedValue({
            keys: [{ name: `${GAME_PREFIX}boggle-aaa` }, { name: `${GAME_PREFIX}boggle-bbb` }]
        });
        vi.spyOn(kv, 'get').mockImplementation(async (key: string) => {
            if (key === `${GAME_PREFIX}boggle-aaa`) return gameA;
            if (key === `${GAME_PREFIX}boggle-bbb`) return gameB;
            return null;
        });

        const open = await storage.getOpenGames();
        expect(open.map(g => g.gameId).sort()).toEqual(['boggle-aaa', 'boggle-bbb']);
        expect(open[0]?.players?.[0]?.name).toBeDefined();
    });

    it('excludes ACTIVE games even if a stale aggregate cache would still list them', async () => {
        const active = pendingGame('boggle-active', 'Host');
        activateGameFromLobby(active, Date.now());
        const storage = GameStorage.create({ env: { BOGGLE_KV: {} } } as App.Platform);
        const kv = (
            storage as unknown as {
                kv: {
                    list: (prefix?: string) => Promise<{ keys: Array<{ name: string }> }>;
                    get: <T>(key: string) => Promise<T | null>;
                };
            }
        ).kv;

        vi.spyOn(kv, 'list').mockResolvedValue({
            keys: [{ name: `${GAME_PREFIX}boggle-active` }]
        });
        vi.spyOn(kv, 'get').mockResolvedValue(active);

        const open = await storage.getOpenGames();
        expect(open).toEqual([]);
    });

    it('excludes full PENDING games with no empty seats', async () => {
        const full = pendingGame('boggle-full', 'Host', 2);
        full.players[1] = { ...full.players[1]!, name: 'Guest' };
        const storage = GameStorage.create({ env: { BOGGLE_KV: {} } } as App.Platform);
        const kv = (
            storage as unknown as {
                kv: {
                    list: (prefix?: string) => Promise<{ keys: Array<{ name: string }> }>;
                    get: <T>(key: string) => Promise<T | null>;
                };
            }
        ).kv;

        vi.spyOn(kv, 'list').mockResolvedValue({
            keys: [{ name: `${GAME_PREFIX}boggle-full` }]
        });
        vi.spyOn(kv, 'get').mockResolvedValue(full);

        const open = await storage.getOpenGames();
        expect(open).toEqual([]);
    });
});
