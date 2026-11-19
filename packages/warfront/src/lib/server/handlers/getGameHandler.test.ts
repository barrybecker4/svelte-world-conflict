import { describe, expect, it, vi } from 'vitest';
import { getGamePayload, getRematchLink } from './getGameHandler';
import { createPlayer } from '#lib/server/api-utils.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';

function pendingRecord(): GameRecord {
    return {
        gameId: 'wf_1',
        status: 'PENDING',
        players: [createPlayer('Host', 0, false)],
        createdAt: 10,
        lastUpdateAt: 10,
        gameType: 'MULTIPLAYER',
        pendingConfiguration: {
            playerSlots: [{ slotIndex: 0, type: 'Set', name: 'Host' }],
            settings: {
                arenaId: 'frostRift',
                fogOfWar: true,
                gameSpeed: 1,
                unitCap: 100,
                scorchedEarthFade: 'never'
            }
        }
    };
}

describe('getGamePayload', () => {
    it('returns not_found when missing', async () => {
        const storage = {
            loadGame: vi.fn(async () => null),
            ensureRoomStarted: vi.fn()
        };
        expect(await getGamePayload('wf_missing', storage as never)).toEqual({ kind: 'not_found' });
        expect(storage.ensureRoomStarted).not.toHaveBeenCalled();
    });

    it('returns PENDING payload without starting the room', async () => {
        const record = pendingRecord();
        const storage = {
            loadGame: vi.fn(async () => record),
            ensureRoomStarted: vi.fn()
        };
        const result = await getGamePayload('wf_1', storage as never);
        expect(result).toEqual({
            kind: 'ok',
            payload: {
                status: 'PENDING',
                gameId: 'wf_1',
                players: record.players,
                pendingConfiguration: record.pendingConfiguration,
                createdAt: 10,
                rematchArrivedSlots: undefined
            }
        });
        expect(storage.ensureRoomStarted).not.toHaveBeenCalled();
    });

    it('refreshes ACTIVE games from the room when state is present', async () => {
        const state = { gameId: 'wf_1', phase: 'playing' } as WarfrontState;
        const active: GameRecord = {
            gameId: 'wf_1',
            status: 'ACTIVE',
            players: [createPlayer('Host', 0, false)],
            createdAt: 1,
            lastUpdateAt: 2,
            gameType: 'MULTIPLAYER',
            gameState: state
        };
        const refreshed: GameRecord = {
            ...active,
            gameState: { ...state, tick: 9 } as WarfrontState
        };
        const storage = {
            loadGame: vi
                .fn()
                .mockResolvedValueOnce(active)
                .mockResolvedValueOnce(refreshed),
            ensureRoomStarted: vi.fn(async () => true)
        };

        const result = await getGamePayload('wf_1', storage as never);
        expect(storage.ensureRoomStarted).toHaveBeenCalledWith('wf_1');
        expect(storage.loadGame).toHaveBeenNthCalledWith(2, 'wf_1', { preferRoom: true });
        expect(result).toEqual({
            kind: 'ok',
            payload: {
                status: 'ACTIVE',
                gameId: 'wf_1',
                gameState: refreshed.gameState,
                playMode: 'room',
                rematchGameId: undefined
            }
        });
    });

    it('keeps ACTIVE record when room refresh has no state', async () => {
        const state = { gameId: 'wf_1', phase: 'playing' } as WarfrontState;
        const active: GameRecord = {
            gameId: 'wf_1',
            status: 'ACTIVE',
            players: [createPlayer('Host', 0, false)],
            createdAt: 1,
            lastUpdateAt: 2,
            gameType: 'MULTIPLAYER',
            gameState: state
        };
        const storage = {
            loadGame: vi
                .fn()
                .mockResolvedValueOnce(active)
                .mockResolvedValueOnce({ ...active, gameState: undefined }),
            ensureRoomStarted: vi.fn(async () => true)
        };

        const result = await getGamePayload('wf_1', storage as never);
        expect(result).toEqual({
            kind: 'ok',
            payload: {
                status: 'ACTIVE',
                gameId: 'wf_1',
                gameState: state,
                playMode: 'room',
                rematchGameId: undefined
            }
        });
    });

    it('skips room start for ACTIVE local games', async () => {
        const state = { gameId: 'wf_1', phase: 'playing' } as WarfrontState;
        const active: GameRecord = {
            gameId: 'wf_1',
            status: 'ACTIVE',
            playMode: 'local',
            players: [createPlayer('Host', 0, false)],
            createdAt: 1,
            lastUpdateAt: 2,
            gameType: 'AI',
            gameState: state
        };
        const storage = {
            loadGame: vi.fn(async () => active),
            ensureRoomStarted: vi.fn()
        };

        const result = await getGamePayload('wf_1', storage as never);
        expect(storage.ensureRoomStarted).not.toHaveBeenCalled();
        expect(result).toEqual({
            kind: 'ok',
            payload: {
                status: 'ACTIVE',
                gameId: 'wf_1',
                gameState: state,
                playMode: 'local',
                rematchGameId: undefined
            }
        });
    });

    it('returns rematchGameId on COMPLETED without preferring the room', async () => {
        const state = { gameId: 'wf_1', phase: 'finished' } as WarfrontState;
        const completed: GameRecord = {
            gameId: 'wf_1',
            status: 'COMPLETED',
            players: [createPlayer('Host', 0, false), createPlayer('Guest', 1, false)],
            createdAt: 1,
            lastUpdateAt: 3,
            gameType: 'MULTIPLAYER',
            gameState: state,
            rematchGameId: 'wf_rematch'
        };
        const storage = {
            loadGame: vi.fn(async () => completed),
            ensureRoomStarted: vi.fn()
        };

        const result = await getGamePayload('wf_1', storage as never);
        expect(storage.ensureRoomStarted).not.toHaveBeenCalled();
        expect(storage.loadGame).toHaveBeenCalledOnce();
        expect(result).toEqual({
            kind: 'ok',
            payload: {
                status: 'COMPLETED',
                gameId: 'wf_1',
                gameState: state,
                playMode: 'room',
                rematchGameId: 'wf_rematch'
            }
        });
    });

    it('skips preferRoom refresh for ACTIVE finished so rematchGameId is not dropped', async () => {
        const state = { gameId: 'wf_1', phase: 'finished' } as WarfrontState;
        const finished: GameRecord = {
            gameId: 'wf_1',
            status: 'ACTIVE',
            players: [createPlayer('Host', 0, false), createPlayer('Guest', 1, false)],
            createdAt: 1,
            lastUpdateAt: 3,
            gameType: 'MULTIPLAYER',
            gameState: state,
            rematchGameId: 'wf_rematch'
        };
        const storage = {
            loadGame: vi.fn(async () => finished),
            ensureRoomStarted: vi.fn()
        };

        const result = await getGamePayload('wf_1', storage as never);
        expect(storage.ensureRoomStarted).not.toHaveBeenCalled();
        expect(storage.loadGame).toHaveBeenCalledOnce();
        expect(result).toEqual({
            kind: 'ok',
            payload: {
                status: 'ACTIVE',
                gameId: 'wf_1',
                gameState: state,
                playMode: 'room',
                rematchGameId: 'wf_rematch'
            }
        });
    });
});

describe('getRematchLink', () => {
    it('reads rematchGameId from KV and does not prefer the room', async () => {
        const storage = {
            loadGame: vi.fn(async () => ({ rematchGameId: 'wf_next' }))
        };
        await expect(getRematchLink('wf_1', storage as never)).resolves.toEqual({
            kind: 'ok',
            rematchGameId: 'wf_next'
        });
        expect(storage.loadGame).toHaveBeenCalledWith('wf_1', { preferKv: true });
    });

    it('returns not_found when KV has no record', async () => {
        const storage = { loadGame: vi.fn(async () => null) };
        await expect(getRematchLink('wf_missing', storage as never)).resolves.toEqual({ kind: 'not_found' });
    });
});
