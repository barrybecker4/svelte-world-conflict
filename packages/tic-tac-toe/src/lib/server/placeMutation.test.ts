import { describe, expect, it, vi } from 'vitest';
import { VersionConflictError, mutateGameRecordWithRetry } from 'multiplayer-framework/shared';
import { createInitialState } from '#lib/game/logic.js';
import type { GameRecord } from '#lib/game/types.js';
import { applyPlaceMutation } from './placeMutation';

function activeGame(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1000;
    return {
        gameId: 'ttt-place',
        status: 'ACTIVE',
        players: [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'B', color: '#0f0', isAI: false }
        ],
        tttState: createInitialState('ttt-place'),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        currentPlayerSlot: 0,
        ...overrides
    };
}

describe('applyPlaceMutation', () => {
    it('places on empty cell and advances turn', () => {
        const game = activeGame();
        const result = applyPlaceMutation(game, 0, 0, 2000);
        expect(result).toEqual({ ok: true });
        expect(game.tttState.board[0]).toBe('X');
        expect(game.currentPlayerSlot).toBe(1);
        expect(game.lastUpdateAt).toBe(2000);
    });

    it('rejects wrong turn', () => {
        const game = activeGame();
        expect(applyPlaceMutation(game, 0, 1, 2000)).toEqual({
            ok: false,
            status: 400,
            error: 'Not your turn'
        });
    });

    it('rejects occupied cells', () => {
        const game = activeGame();
        expect(applyPlaceMutation(game, 0, 0, 2000)).toEqual({ ok: true });
        expect(applyPlaceMutation(game, 0, 1, 3000)).toEqual({
            ok: false,
            status: 400,
            error: 'Cell already taken'
        });
    });

    it('rejects moves when the game is not active', () => {
        const game = activeGame({ status: 'PENDING' });
        expect(applyPlaceMutation(game, 0, 0, 2000)).toEqual({
            ok: false,
            status: 400,
            error: 'Game is not in progress'
        });
    });

    it('completes the game on a winning place', () => {
        const game = activeGame({
            tttState: {
                gameId: 'ttt-place',
                board: ['X', 'X', '', 'O', 'O', '', '', '', ''],
                currentPlayer: 0,
                winner: null
            }
        });
        expect(applyPlaceMutation(game, 2, 0, 2500)).toEqual({ ok: true });
        expect(game.status).toBe('COMPLETED');
        expect(game.tttState.winner).toBe(0);
        expect(game.currentPlayerSlot).toBe(0);
    });

    it('completes the game on a drawing place', () => {
        const game = activeGame({
            tttState: {
                gameId: 'ttt-place',
                board: ['X', 'O', 'X', 'X', 'O', 'O', 'O', 'X', ''],
                currentPlayer: 0,
                winner: null
            }
        });
        expect(applyPlaceMutation(game, 8, 0, 2500)).toEqual({ ok: true });
        expect(game.status).toBe('COMPLETED');
        expect(game.tttState.winner).toBe('draw');
    });
});

describe('place via mutateGameRecordWithRetry', () => {
    it('retries after version conflict', async () => {
        const v1 = activeGame({ lastUpdateAt: 1000 });
        const v2 = activeGame({ lastUpdateAt: 2000 });
        const loadGame = vi
            .fn()
            .mockResolvedValueOnce(structuredClone(v1))
            .mockResolvedValueOnce(structuredClone(v2));
        const saveGame = vi
            .fn()
            .mockRejectedValueOnce(new VersionConflictError(1000, 2000, 'conflict'))
            .mockResolvedValueOnce(undefined);

        const outcome = await mutateGameRecordWithRetry({
            storage: { loadGame, saveGame },
            gameId: 'ttt-place',
            apply: (game, now) => applyPlaceMutation(game, 4, 0, now)
        });

        expect(outcome.kind).toBe('success');
        expect(loadGame).toHaveBeenCalledTimes(2);
        expect(saveGame).toHaveBeenCalledTimes(2);
    });
});
