import { describe, it, expect, vi, beforeEach } from 'vitest';
import { GameStorage, roomCodes } from './GameStorage';
import { createNewGameRecord } from '#lib/game/lifecycle/createGameRecord.js';
import { activateGameFromLobby } from '#lib/game/lifecycle/startFromLobby.js';
import { PLAYER_COLORS, STALE_GAME_TIMEOUT_MS } from '#lib/game/constants.js';
import type { GameRecord, OpenGameInfo, OpenGamesList } from '#lib/game/types.js';

const OPEN_GAMES_KEY = 'sudoku_race_open_games';
const GAME_PREFIX = 'sudoku_race_game:';

const defaultSettings = {
    playMode: 'competitive' as const,
    difficulty: 'easy' as const,
    gridSize: 9 as const,
    allowValidation: true,
    showValidationReasons: false,
    allowPencilMarks: true,
    allowCellNotes: false,
    mistakeLimit: 5 as const
};

function pendingGame(id: string, host: string, maxPlayers = 3): GameRecord {
    return createNewGameRecord(id, host, maxPlayers, PLAYER_COLORS, defaultSettings);
}

function toInfo(game: GameRecord): OpenGameInfo {
    const s = game.sudoku.settings;
    return {
        gameId: game.gameId,
        status: game.status,
        createdAt: game.createdAt,
        playerCount: game.players.filter(p => p.name).length,
        maxPlayers: game.maxPlayers,
        playMode: s.playMode,
        difficulty: s.difficulty,
        gridSize: s.gridSize,
        allowValidation: s.allowValidation,
        showValidationReasons: s.showValidationReasons,
        allowPencilMarks: s.allowPencilMarks,
        allowCellNotes: s.allowCellNotes,
        mistakeLimit: s.mistakeLimit,
        players: game.players
    };
}

type KvMock = {
    get: <T>(key: string) => Promise<T | null>;
    put: (key: string, value: unknown) => Promise<void>;
    delete: (key: string) => Promise<void>;
};

function getKv(storage: GameStorage): KvMock {
    return (
        storage as unknown as {
            kv: KvMock;
        }
    ).kv;
}

describe('GameStorage.getOpenGames', () => {
    beforeEach(() => {
        vi.restoreAllMocks();
        vi.spyOn(roomCodes, 'release').mockResolvedValue(undefined);
    });

    it('lists PENDING games with open seats from the open-games index', async () => {
        const gameA = pendingGame('sudoku-aaa', 'Alice');
        const gameB = pendingGame('sudoku-bbb', 'Bob');
        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const kv = getKv(storage);

        vi.spyOn(kv, 'get').mockImplementation(async (key: string) => {
            if (key === OPEN_GAMES_KEY) {
                return {
                    games: [toInfo(gameA), toInfo(gameB)],
                    lastUpdated: Date.now()
                } satisfies OpenGamesList;
            }
            return null;
        });

        const open = await storage.getOpenGames();
        expect(open.map(g => g.gameId).sort()).toEqual(['sudoku-aaa', 'sudoku-bbb']);
        expect(open[0]?.players?.[0]?.name).toBeDefined();
    });

    it('prunes PENDING games older than STALE_GAME_TIMEOUT_MS from the index and KV', async () => {
        const fresh = pendingGame('sudoku-fresh', 'Fresh');
        const stale = pendingGame('sudoku-stale', 'Stale');
        stale.createdAt = Date.now() - STALE_GAME_TIMEOUT_MS - 1;

        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const kv = getKv(storage);
        const remote = (storage as unknown as { remote: { deleteGame: (id: string) => Promise<void> } }).remote;

        let openList: OpenGamesList = {
            games: [toInfo(fresh), toInfo(stale)],
            lastUpdated: Date.now()
        };

        vi.spyOn(kv, 'get').mockImplementation(async (key: string) => {
            if (key === OPEN_GAMES_KEY) return openList;
            return null;
        });
        const putSpy = vi.spyOn(kv, 'put').mockImplementation(async (key: string, value: unknown) => {
            if (key === OPEN_GAMES_KEY) {
                openList = value as OpenGamesList;
            }
        });
        const deleteSpy = vi.spyOn(kv, 'delete').mockResolvedValue(undefined);
        vi.spyOn(remote, 'deleteGame').mockResolvedValue(undefined);

        const open = await storage.getOpenGames();

        expect(open.map(g => g.gameId)).toEqual(['sudoku-fresh']);
        expect(deleteSpy).toHaveBeenCalledWith(`${GAME_PREFIX}sudoku-stale`);
        expect(roomCodes.release).toHaveBeenCalledExactlyOnceWith('sudoku-stale');
        expect(putSpy).toHaveBeenCalledWith(
            OPEN_GAMES_KEY,
            expect.objectContaining({
                games: expect.not.arrayContaining([expect.objectContaining({ gameId: 'sudoku-stale' })])
            })
        );
    });

    it('excludes ACTIVE games from the index', async () => {
        const active = pendingGame('sudoku-active', 'Host');
        activateGameFromLobby(active, Date.now());
        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const kv = getKv(storage);

        vi.spyOn(kv, 'get').mockResolvedValue({
            games: [toInfo(active)],
            lastUpdated: Date.now()
        } satisfies OpenGamesList);

        const open = await storage.getOpenGames();
        expect(open).toEqual([]);
    });

    it('excludes full PENDING games with no empty seats', async () => {
        const full = pendingGame('sudoku-full', 'Host', 2);
        full.players[1] = { ...full.players[1]!, name: 'Guest' };
        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const kv = getKv(storage);

        vi.spyOn(kv, 'get').mockResolvedValue({
            games: [toInfo(full)],
            lastUpdated: Date.now()
        } satisfies OpenGamesList);

        const open = await storage.getOpenGames();
        expect(open).toEqual([]);
    });

    it('saveGame adds PENDING open games to the index', async () => {
        const game = pendingGame('sudoku-new', 'Host');
        vi.spyOn(roomCodes, 'assign').mockResolvedValue('ABCD');
        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const kv = getKv(storage);
        const remote = (storage as unknown as { remote: { saveGame: () => Promise<void> } }).remote;

        let openList: OpenGamesList | null = null;
        vi.spyOn(kv, 'get').mockImplementation(async (key: string) => {
            if (key === OPEN_GAMES_KEY) return openList;
            if (key === `${GAME_PREFIX}${game.gameId}`) return null;
            return null;
        });
        const putSpy = vi.spyOn(kv, 'put').mockImplementation(async (key: string, value: unknown) => {
            if (key === OPEN_GAMES_KEY) {
                openList = value as OpenGamesList;
            }
        });
        vi.spyOn(remote, 'saveGame').mockResolvedValue(undefined);

        await storage.saveGame(game);

        expect(putSpy).toHaveBeenCalledWith(
            OPEN_GAMES_KEY,
            expect.objectContaining({
                games: [expect.objectContaining({ gameId: 'sudoku-new', status: 'PENDING', roomCode: 'ABCD' })]
            })
        );
    });

    it('saveGame removes games from the index when they leave the lobby', async () => {
        const game = pendingGame('sudoku-start', 'Host');
        game.roomCode = 'ABCD';
        activateGameFromLobby(game, Date.now());
        const storage = GameStorage.create({ env: { SUDOKU_RACE_KV: {} } } as App.Platform);
        const kv = getKv(storage);
        const remote = (
            storage as unknown as {
                remote: {
                    deleteGame: (id: string) => Promise<void>;
                    saveGame: (...args: unknown[]) => Promise<void>;
                    loadGameMeta: (id: string) => Promise<number | null>;
                };
            }
        ).remote;

        let openList: OpenGamesList = {
            games: [toInfo({ ...game, status: 'PENDING' })],
            lastUpdated: Date.now()
        };
        vi.spyOn(kv, 'get').mockImplementation(async (key: string) => {
            if (key === OPEN_GAMES_KEY) return openList;
            if (key === `${GAME_PREFIX}${game.gameId}`) {
                return { ...game, status: 'PENDING' };
            }
            return null;
        });
        vi.spyOn(kv, 'put').mockImplementation(async (key: string, value: unknown) => {
            if (key === OPEN_GAMES_KEY) {
                openList = value as OpenGamesList;
            }
        });
        vi.spyOn(remote, 'deleteGame').mockResolvedValue(undefined);
        vi.spyOn(remote, 'saveGame').mockResolvedValue(undefined);
        vi.spyOn(remote, 'loadGameMeta').mockResolvedValue(null);

        await storage.saveGame(game);

        expect(openList.games.map(g => g.gameId)).not.toContain('sudoku-start');
        expect(roomCodes.release).toHaveBeenCalledExactlyOnceWith('sudoku-start');
    });
});
