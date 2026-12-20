import { describe, expect, it, vi } from 'vitest';
import { getGamePayload } from './getGameHandler';
import { createPlayer } from '#lib/server/api/index.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { SnakeState } from '#lib/game/entities/gameTypes.js';

function pendingRecord(): GameRecord {
    return {
        gameId: 'sn_1',
        status: 'PENDING',
        players: [createPlayer('Host', 0, false)],
        createdAt: 10,
        lastUpdateAt: 10,
        gameType: 'MULTIPLAYER',
        pendingConfiguration: {
            playerSlots: [{ slotIndex: 0, type: 'Set', name: 'Host' }],
            settings: {
                boardPreset: 'medium',
                speed: 1,
                snakeThickness: 10,
                growthPerFood: 1,
                turnAngleDegrees: 90,
                foodCount: 1,
                foodKind: 'apple',
                wrapBoard: false,
                headOnMode: 'mutual',
                totalRounds: 1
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
        expect(await getGamePayload('sn_missing', storage as never)).toEqual({ kind: 'not_found' });
        expect(storage.ensureRoomStarted).not.toHaveBeenCalled();
    });

    it('returns PENDING payload without starting the room', async () => {
        const record = pendingRecord();
        const storage = {
            loadGame: vi.fn(async () => record),
            ensureRoomStarted: vi.fn()
        };
        const result = await getGamePayload('sn_1', storage as never);
        expect(result).toEqual({
            kind: 'ok',
            payload: {
                status: 'PENDING',
                gameId: 'sn_1',
                players: record.players,
                pendingConfiguration: record.pendingConfiguration,
                createdAt: 10,
                rematchArrivedSlots: undefined,
                roomCode: record.roomCode,
                hostSlotIndex: record.pendingConfiguration?.hostSlotIndex
            }
        });
        expect(storage.ensureRoomStarted).not.toHaveBeenCalled();
    });

    it('skips room start for ACTIVE local games', async () => {
        const state = { gameId: 'sn_1', phase: 'playing' } as SnakeState;
        const active: GameRecord = {
            gameId: 'sn_1',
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

        const result = await getGamePayload('sn_1', storage as never);
        expect(storage.ensureRoomStarted).not.toHaveBeenCalled();
        expect(result).toEqual({
            kind: 'ok',
            payload: {
                status: 'ACTIVE',
                gameId: 'sn_1',
                gameState: state,
                playMode: 'local',
                rematchGameId: undefined
            }
        });
    });

    it('refreshes ACTIVE room games from the room when state is present', async () => {
        const state = { gameId: 'sn_1', phase: 'playing' } as SnakeState;
        const active: GameRecord = {
            gameId: 'sn_1',
            status: 'ACTIVE',
            playMode: 'room',
            players: [createPlayer('Host', 0, false)],
            createdAt: 1,
            lastUpdateAt: 2,
            gameType: 'MULTIPLAYER',
            gameState: state
        };
        const refreshed: GameRecord = {
            ...active,
            gameState: { ...state, tick: 9 } as SnakeState
        };
        const storage = {
            loadGame: vi.fn().mockResolvedValueOnce(active).mockResolvedValueOnce(refreshed),
            ensureRoomStarted: vi.fn(async () => true)
        };

        const result = await getGamePayload('sn_1', storage as never);
        expect(storage.ensureRoomStarted).toHaveBeenCalledWith('sn_1');
        expect(storage.loadGame).toHaveBeenNthCalledWith(2, 'sn_1', { preferRoom: true });
        expect(result).toEqual({
            kind: 'ok',
            payload: {
                status: 'ACTIVE',
                gameId: 'sn_1',
                gameState: refreshed.gameState,
                playMode: 'room',
                rematchGameId: undefined
            }
        });
    });
});
