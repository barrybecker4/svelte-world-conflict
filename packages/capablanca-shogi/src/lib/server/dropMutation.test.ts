import { describe, expect, it, vi } from 'vitest';
import { VersionConflictError, mutateGameRecordWithRetry } from 'multiplayer-framework/shared';
import { createInitialState } from '#lib/game/logic/index.js';
import { legalDropSquares } from '#lib/game/logic/drops.js';
import type { GameRecord } from '#lib/game/types.js';
import { applyDropMutation } from './dropMutation';

function fixedRng(): () => number {
    let i = 0;
    const seq = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.15, 0.25, 0.35];
    return () => seq[i++ % seq.length]!;
}

function activeGameWithKnightInHand(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1000;
    const gameState = createInitialState('csc-drop', fixedRng());
    gameState.captures[gameState.currentPlayer] = ['knight'];
    return {
        gameId: 'csc-drop',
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

describe('applyDropMutation', () => {
    it('drops a captured knight onto a legal square', () => {
        const game = activeGameWithKnightInHand();
        const before = game.gameState.currentPlayer;
        const to = legalDropSquares(game.gameState, 'knight')[0];
        expect(to).toBeTruthy();
        const result = applyDropMutation(
            game,
            { playerSlotIndex: before, pieceType: 'knight', to },
            2000
        );
        expect(result).toEqual({ ok: true });
        expect(game.lastUpdateAt).toBe(2000);
        expect(game.gameState.board[to![0]]![to![1]]).toEqual({
            type: 'knight',
            player: before
        });
        expect(game.gameState.currentPlayer).not.toBe(before);
    });

    it('rejects wrong turn', () => {
        const game = activeGameWithKnightInHand();
        const other = game.gameState.currentPlayer === 0 ? 1 : 0;
        const to = legalDropSquares(game.gameState, 'knight')[0]!;
        expect(
            applyDropMutation(game, { playerSlotIndex: other, pieceType: 'knight', to }, 2000)
        ).toEqual({
            ok: false,
            status: 400,
            error: 'Not your turn'
        });
    });
});

describe('drop via mutateGameRecordWithRetry', () => {
    it('retries after version conflict', async () => {
        const v1 = activeGameWithKnightInHand({ lastUpdateAt: 1000 });
        const v2 = activeGameWithKnightInHand({ lastUpdateAt: 2000 });
        const to = legalDropSquares(v1.gameState, 'knight')[0]!;
        const body = {
            playerSlotIndex: v1.gameState.currentPlayer,
            pieceType: 'knight' as const,
            to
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
            gameId: 'csc-drop',
            apply: (game, now) => applyDropMutation(game, body, now)
        });

        expect(outcome.kind).toBe('success');
        expect(saveGame).toHaveBeenCalledTimes(2);
    });
});
