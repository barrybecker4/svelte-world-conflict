import { describe, expect, it, vi } from 'vitest';
import { VersionConflictError, mutateGameRecordWithRetry } from 'multiplayer-framework/shared';
import { createInitialState } from '#lib/game/logic/index.js';
import type { GameRecord } from '#lib/game/types.js';
import { applyPawnReplaceMutation } from './pawnReplaceMutation';

function fixedRng(): () => number {
    let i = 0;
    const seq = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.15, 0.25, 0.35];
    return () => seq[i++ % seq.length]!;
}

function pawnReplaceGame(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1000;
    const gameState = createInitialState('csc-pr', fixedRng());
    const player = gameState.currentPlayer;
    const sq: [number, number] = [player === 0 ? 7 : 0, 4];
    gameState.board[sq[0]]![sq[1]] = { type: 'pawn', player };
    gameState.phase = 'pawn_replace';
    gameState.pendingPawnSquare = sq;
    return {
        gameId: 'csc-pr',
        status: 'ACTIVE',
        players: [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'B', color: '#0f0', isAI: false }
        ],
        gameState,
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        currentPlayerSlot: player,
        ...overrides
    };
}

describe('applyPawnReplaceMutation', () => {
    it('promotes pending pawn to queen', () => {
        const game = pawnReplaceGame();
        const before = game.gameState.currentPlayer;
        const sq = game.gameState.pendingPawnSquare!;
        const result = applyPawnReplaceMutation(
            game,
            { playerSlotIndex: before, pieceType: 'queen' },
            2000
        );
        expect(result).toEqual({ ok: true });
        expect(game.lastUpdateAt).toBe(2000);
        expect(game.gameState.phase).toBe('playing');
        expect(game.gameState.board[sq[0]]![sq[1]]).toEqual({ type: 'queen', player: before });
        expect(game.gameState.currentPlayer).not.toBe(before);
    });

    it('rejects when not in pawn_replace phase', () => {
        const game = pawnReplaceGame();
        game.gameState.phase = 'playing';
        game.gameState.pendingPawnSquare = null;
        expect(
            applyPawnReplaceMutation(
                game,
                { playerSlotIndex: game.gameState.currentPlayer, pieceType: 'queen' },
                2000
            )
        ).toEqual({
            ok: false,
            status: 400,
            error: 'Not in pawn replacement phase'
        });
    });
});

describe('pawn-replace via mutateGameRecordWithRetry', () => {
    it('retries after version conflict', async () => {
        const v1 = pawnReplaceGame({ lastUpdateAt: 1000 });
        const v2 = pawnReplaceGame({ lastUpdateAt: 2000 });
        const body = {
            playerSlotIndex: v1.gameState.currentPlayer,
            pieceType: 'queen' as const
        };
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
            gameId: 'csc-pr',
            apply: (game, now) => applyPawnReplaceMutation(game, body, now)
        });

        expect(outcome.kind).toBe('success');
        expect(saveGame).toHaveBeenCalledTimes(2);
    });
});
