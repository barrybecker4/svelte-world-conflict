import { describe, expect, it, vi } from 'vitest';
import { VersionConflictError, mutateGameRecordWithRetry } from 'multiplayer-framework/shared';
import { createInitialState } from '#lib/game/logic/index.js';
import { legalMovesForPlayer } from '#lib/game/logic/moves.js';
import type { GameRecord } from '#lib/game/types.js';
import type { NormalMove } from '#lib/game/logic/index.js';
import { applyBoardMoveMutation } from './moveMutation';

/** Deterministic setup so OCC retry loads the same legal board. */
function fixedRng(): () => number {
    let i = 0;
    const seq = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.15, 0.25, 0.35];
    return () => seq[i++ % seq.length]!;
}

function activeGame(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1000;
    const gameState = createInitialState('csc-move', fixedRng());
    return {
        gameId: 'csc-move',
        status: 'ACTIVE',
        players: [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'B', color: '#0f0', isAI: false }
        ],
        gameState,
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        currentPlayerSlot: gameState.currentPlayer,
        ...overrides
    };
}

describe('applyBoardMoveMutation', () => {
    it('applies a legal opening move', () => {
        const game = activeGame();
        const before = game.gameState.currentPlayer;
        const legal = legalMovesForPlayer(game.gameState).find(m => m.type === 'move') as NormalMove;
        expect(legal).toBeTruthy();
        const result = applyBoardMoveMutation(
            game,
            {
                playerSlotIndex: before,
                from: legal.from,
                to: legal.to
            },
            2000
        );
        expect(result).toEqual({ ok: true });
        expect(game.lastUpdateAt).toBe(2000);
        expect(game.gameState.currentPlayer).not.toBe(before);
        expect(game.currentPlayerSlot).toBe(game.gameState.currentPlayer);
    });

    it('rejects wrong turn', () => {
        const game = activeGame();
        const other = game.gameState.currentPlayer === 0 ? 1 : 0;
        expect(
            applyBoardMoveMutation(game, { playerSlotIndex: other, from: [6, 0], to: [5, 0] }, 2000)
        ).toEqual({
            ok: false,
            status: 400,
            error: 'Not your turn'
        });
    });
});

describe('board move via mutateGameRecordWithRetry', () => {
    it('retries after version conflict', async () => {
        const v1 = activeGame({ lastUpdateAt: 1000 });
        const v2 = activeGame({ lastUpdateAt: 2000 });
        const legal = legalMovesForPlayer(v1.gameState).find(m => m.type === 'move') as NormalMove;
        const body = {
            playerSlotIndex: v1.gameState.currentPlayer,
            from: legal.from,
            to: legal.to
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
            gameId: 'csc-move',
            apply: (game, now) => applyBoardMoveMutation(game, body, now)
        });

        expect(outcome.kind).toBe('success');
        expect(saveGame).toHaveBeenCalledTimes(2);
    });
});
