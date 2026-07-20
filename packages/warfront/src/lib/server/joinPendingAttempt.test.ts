import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPlayer } from './api-utils';
import type { GameStorage } from './storage/GameStorage';
import type { GameRecord } from './storage/types';

vi.mock('$lib/server/websocket/WebSocketNotifier', () => ({
    WebSocketNotifications: {
        playerJoined: vi.fn(async () => undefined),
        lobbyGameUpdated: vi.fn(async () => undefined),
        gameStarted: vi.fn(async () => undefined),
        lobbyGameRemoved: vi.fn(async () => undefined)
    }
}));

vi.mock('$lib/server/api-utils', async importOriginal => {
    const actual = await importOriginal<typeof import('./api-utils')>();
    return {
        ...actual,
        startGame: vi.fn(async () => ({ success: false }))
    };
});

import { attemptJoinPendingGame } from './joinPendingAttempt';
import { startGame } from './api-utils';

function pendingGame(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'wf_join',
        status: 'PENDING',
        players: [createPlayer('Host', 0, false)],
        createdAt: 1,
        lastUpdateAt: 1,
        gameType: 'MULTIPLAYER',
        pendingConfiguration: {
            playerSlots: [
                { slotIndex: 0, type: 'Set', name: 'Host' },
                { slotIndex: 1, type: 'Open' }
            ],
            settings: { arenaId: 'frostRift', fogOfWar: true, gameSpeed: 1, unitCap: 100 }
        },
        ...overrides
    };
}

function mockStorage(record: GameRecord | null, extras: Partial<GameStorage> = {}): GameStorage {
    return {
        loadGame: vi.fn(async () => record),
        addPlayerToGameFromRecord: vi.fn(async (game, player) => {
            game.players.push(player);
            return { ok: true as const };
        }),
        canGameStart: vi.fn(async () => false),
        ...extras
    } as unknown as GameStorage;
}

describe('attemptJoinPendingGame', () => {
    beforeEach(() => {
        vi.mocked(startGame).mockReset();
        vi.mocked(startGame).mockResolvedValue({ success: false });
    });

    it('fails when game is missing', async () => {
        const storage = mockStorage(null);
        const result = await attemptJoinPendingGame('wf_join', 'Joiner', storage);
        expect(result).toEqual({ outcome: 'fail', error: 'Game not found', statusCode: 404 });
    });

    it('fails on duplicate name', async () => {
        const storage = mockStorage(pendingGame());
        const result = await attemptJoinPendingGame('wf_join', 'Host', storage);
        expect(result.outcome).toBe('fail');
        if (result.outcome === 'fail') {
            expect(result.statusCode).toBe(400);
        }
    });

    it('fails when full', async () => {
        const storage = mockStorage(
            pendingGame({
                players: [createPlayer('Host', 0, false), createPlayer('Other', 1, false)],
                pendingConfiguration: {
                    playerSlots: [
                        { slotIndex: 0, type: 'Set' },
                        { slotIndex: 1, type: 'Set' }
                    ],
                    settings: {}
                }
            })
        );
        const result = await attemptJoinPendingGame('wf_join', 'Joiner', storage);
        expect(result).toEqual({ outcome: 'fail', error: 'Game is full', statusCode: 400 });
    });

    it('joins an open slot', async () => {
        const record = pendingGame();
        const storage = mockStorage(record);
        const result = await attemptJoinPendingGame('wf_join', 'Joiner', storage);
        expect(result.outcome).toBe('success');
        if (result.outcome === 'success') {
            expect(result.result.player.slotIndex).toBe(1);
            expect(result.result.gameStarted).toBe(false);
        }
    });

    it('fails loudly when auto-start fails after join fills the lobby', async () => {
        const record = pendingGame();
        const storage = mockStorage(record, {
            canGameStart: vi.fn(async () => true)
        });
        vi.mocked(startGame).mockResolvedValue({ success: false });

        const result = await attemptJoinPendingGame('wf_join', 'Joiner', storage);
        expect(result).toEqual({
            outcome: 'fail',
            error: 'Joined but failed to start the full game',
            statusCode: 400
        });
    });
});
