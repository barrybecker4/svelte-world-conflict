import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GameStorage, roomCodes } from './GameStorage';
import { gameRecordToLobbySummary } from './lobby/lobbySummary';
import { summaryToOpenGameDisplay, toOpenGameDisplay } from '#lib/lobbyState.js';
import { createNewGameRecord } from '#lib/game/initialState.js';
import { activateGameFromLobby } from '#lib/game/startFromLobby.js';
import { PLAYER_COLORS } from '#lib/game/constants.js';
import type { GameRecord, OpenGamesList } from '#lib/game/types.js';

const GAME_PREFIX = 'boggle_game:';
const OPEN_GAMES_KEY = 'boggle_open_games';

function pendingGame(id: string, host: string, maxPlayers = 3): GameRecord {
    return createNewGameRecord(id, host, maxPlayers, PLAYER_COLORS, 180_000);
}

function openGamesList(...games: GameRecord[]): OpenGamesList {
    return {
        games: games.map(game => ({
            gameId: game.gameId,
            status: game.status,
            createdAt: game.createdAt,
            playerCount: game.players.filter(p => p.name).length,
            maxPlayers: game.maxPlayers,
            roundDurationMinutes: 3,
            boardSize: 4,
            players: game.players
        })),
        lastUpdated: Date.now()
    };
}

describe('GameStorage.getOpenGames', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
    });

    it('lists PENDING games with open seats from the open-games cache', async () => {
        const gameA = pendingGame('boggle-aaa', 'Alice');
        const gameB = pendingGame('boggle-bbb', 'Bob');
        const storage = GameStorage.create({ env: { BOGGLE_KV: {} } } as App.Platform);
        const kv = (
            storage as unknown as {
                kv: {
                    get: <T>(key: string) => Promise<T | null>;
                };
            }
        ).kv;

        vi.spyOn(kv, 'get').mockImplementation(async (key: string) => {
            if (key === OPEN_GAMES_KEY) return openGamesList(gameA, gameB);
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
                    get: <T>(key: string) => Promise<T | null>;
                };
            }
        ).kv;

        vi.spyOn(kv, 'get').mockImplementation(async (key: string) => {
            if (key === OPEN_GAMES_KEY) {
                return openGamesList(active);
            }
            return null;
        });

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
                    get: <T>(key: string) => Promise<T | null>;
                };
            }
        ).kv;

        vi.spyOn(kv, 'get').mockImplementation(async (key: string) => {
            if (key === OPEN_GAMES_KEY) return openGamesList(full);
            return null;
        });

        const open = await storage.getOpenGames();
        expect(open).toEqual([]);
    });
});

describe('GameStorage.saveGame open-games cache', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        vi.spyOn(roomCodes, 'release').mockResolvedValue(undefined);
    });

    it('adds a new PENDING game to the open-games cache on save', async () => {
        const game = pendingGame('boggle-new', 'Alice');
        vi.spyOn(roomCodes, 'assign').mockResolvedValue('ABCD');
        const storage = GameStorage.create({ env: { BOGGLE_KV: {} } } as App.Platform);
        const remote = (
            storage as unknown as { remote: { loadGame: () => Promise<null>; saveGame: () => Promise<void> } }
        ).remote;
        vi.spyOn(remote, 'loadGame').mockResolvedValue(null);
        vi.spyOn(remote, 'saveGame').mockResolvedValue(undefined);
        const kv = (
            storage as unknown as {
                kv: {
                    get: <T>(key: string) => Promise<T | null>;
                    put: (key: string, value: unknown) => Promise<void>;
                };
            }
        ).kv;

        const cacheWrites: OpenGamesList[] = [];
        vi.spyOn(kv, 'get').mockImplementation(async (key: string) => {
            if (key === `${GAME_PREFIX}boggle-new`) return null;
            if (key === OPEN_GAMES_KEY) return { games: [], lastUpdated: 0 };
            return null;
        });
        vi.spyOn(kv, 'put').mockImplementation(async (key: string, value: unknown) => {
            if (key === OPEN_GAMES_KEY) cacheWrites.push(value as OpenGamesList);
        });

        await storage.saveGame(game);

        expect(cacheWrites).toHaveLength(1);
        expect(cacheWrites[0]?.games.map(g => g.gameId)).toEqual(['boggle-new']);
        expect(toOpenGameDisplay(cacheWrites[0]!.games[0]!).roomCode).toBe('ABCD');
        expect(summaryToOpenGameDisplay(gameRecordToLobbySummary(game)).roomCode).toBe('ABCD');
    });

    it('removes a game from the open-games cache when it becomes ACTIVE', async () => {
        const game = pendingGame('boggle-start', 'Host');
        activateGameFromLobby(game, Date.now());
        const storage = GameStorage.create({ env: { BOGGLE_KV: {} } } as App.Platform);
        const kv = (
            storage as unknown as {
                kv: {
                    get: <T>(key: string) => Promise<T | null>;
                    put: (key: string, value: unknown) => Promise<void>;
                };
                remote: { saveGame: (...args: unknown[]) => Promise<void> };
            }
        ).kv;

        vi.spyOn(kv, 'get').mockImplementation(async (key: string) => {
            if (key === OPEN_GAMES_KEY) return openGamesList(pendingGame('boggle-start', 'Host'));
            return null;
        });
        const cacheWrites: OpenGamesList[] = [];
        vi.spyOn(kv, 'put').mockImplementation(async (key: string, value: unknown) => {
            if (key === OPEN_GAMES_KEY) cacheWrites.push(value as OpenGamesList);
        });
        vi.spyOn(
            (storage as unknown as { remote: { saveGame: (...args: unknown[]) => Promise<void> } }).remote,
            'saveGame'
        ).mockResolvedValue();

        await storage.saveGame(game);

        expect(cacheWrites.some(list => list.games.every(g => g.gameId !== 'boggle-start'))).toBe(true);
    });
});
