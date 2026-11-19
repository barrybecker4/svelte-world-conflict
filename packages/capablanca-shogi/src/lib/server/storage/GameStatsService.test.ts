import { describe, it, expect, beforeEach, vi } from 'vitest';
import { GameStatsService } from './GameStatsService';
import type { GameRecord, Player_ } from '#lib/game/types.js';

const mockKVData = new Map<string, unknown>();

vi.mock('../KVStorage', () => ({
    KVStorage: class {
        get = vi.fn(async (key: string) => mockKVData.get(key) ?? null);
        put = vi.fn(async (key: string, value: unknown) => {
            mockKVData.set(key, value);
        });
        delete = vi.fn(async (key: string) => {
            mockKVData.delete(key);
        });
        list = vi.fn(async () => ({ keys: [] }));
    }
}));

vi.mock('multiplayer-framework/shared', () => ({
    logger: {
        debug: vi.fn(),
        info: vi.fn(),
        warn: vi.fn(),
        error: vi.fn()
    }
}));

const mockPlatform = {
    env: {
        CAPABLANCA_SHOGI_KV: {}
    }
} as unknown as App.Platform;

function human(name: string, slotIndex: number): Player_ {
    return { slotIndex, name, color: '#fff', isAI: false };
}

function ai(name: string, slotIndex: number): Player_ {
    return { slotIndex, name, color: '#000', isAI: true, aiDifficulty: 'medium' };
}

function minimalGame(players: Player_[]): GameRecord {
    return {
        gameId: 'csc-test',
        status: 'ACTIVE',
        players,
        gameState: {
            gameId: 'csc-test',
            board: [],
            currentPlayer: 0,
            captures: [[], []],
            castlingRights: [
                { kingside: true, queenside: true },
                { kingside: true, queenside: true }
            ],
            positionHistory: [],
            phase: 'playing',
            pendingPawnSquare: null,
            winner: null,
            initialKingCol: [4, 4],
            initialRookCols: [
                [0, 9],
                [0, 9]
            ]
        },
        createdAt: Date.now(),
        lastMoveAt: Date.now(),
        lastUpdateAt: Date.now(),
        currentPlayerSlot: 0
    };
}

describe('GameStatsService', () => {
    let statsService: GameStatsService;

    beforeEach(() => {
        mockKVData.clear();
        statsService = GameStatsService.create(mockPlatform);
    });

    describe('recordGameStarted', () => {
        it('increments gamesStarted without recording names when no game is passed', async () => {
            await statsService.recordGameStarted();

            const todayKey = new Date().toISOString().split('T')[0];
            const stats = await statsService.getDailyStats(todayKey);
            expect(stats?.gamesStarted).toBe(1);
            expect(stats?.startedPlayerNames).toEqual([]);
        });

        it('records human startedPlayerNames and skips AI', async () => {
            const game = minimalGame([human('Alice', 0), ai('Bot', 1)]);
            await statsService.recordGameStarted(game);

            const todayKey = new Date().toISOString().split('T')[0];
            const stats = await statsService.getDailyStats(todayKey);
            expect(stats?.gamesStarted).toBe(1);
            expect(stats?.startedPlayerNames).toEqual(['Alice']);
            expect(stats?.uniquePlayerNames).toEqual([]);
        });

        it('dedupes names across multiple unfinished starts', async () => {
            await statsService.recordGameStarted(minimalGame([human('Bob', 0), ai('Bot', 1)]));
            await statsService.recordGameStarted(minimalGame([human('Bob', 0), human('Carol', 1)]));

            const todayKey = new Date().toISOString().split('T')[0];
            const stats = await statsService.getDailyStats(todayKey);
            expect(stats?.gamesStarted).toBe(2);
            expect(stats?.startedPlayerNames.sort()).toEqual(['Bob', 'Carol']);
        });
    });

    describe('recordGameCompleted', () => {
        it('records uniquePlayerNames on completion', async () => {
            const game = minimalGame([human('Alice', 0), human('Bob', 1)]);
            game.status = 'COMPLETED';
            game.gameState.phase = 'completed';
            game.gameState.winner = 0;

            await statsService.recordGameCompleted(game);

            const todayKey = new Date().toISOString().split('T')[0];
            const stats = await statsService.getDailyStats(todayKey);
            expect(stats?.completedGames).toBe(1);
            expect(stats?.whiteWins).toBe(1);
            expect(stats?.uniquePlayerNames.sort()).toEqual(['Alice', 'Bob']);
        });
    });

    describe('legacy KV stats without startedPlayerNames', () => {
        it('normalizes missing startedPlayerNames on first read', async () => {
            const todayKey = new Date().toISOString().split('T')[0];
            mockKVData.set(`csc_stats:${todayKey}`, {
                date: todayKey,
                completedGames: 1,
                gamesStarted: 2,
                whiteWins: 1,
                blackWins: 0,
                draws: 0,
                uniquePlayerNames: ['Legacy']
            });

            await statsService.recordGameStarted(minimalGame([human('New', 0), ai('Bot', 1)]));

            const stats = await statsService.getDailyStats(todayKey);
            expect(stats?.startedPlayerNames).toEqual(['New']);
            expect(stats?.uniquePlayerNames).toEqual(['Legacy']);
            expect(stats?.gamesStarted).toBe(3);
        });
    });
});
