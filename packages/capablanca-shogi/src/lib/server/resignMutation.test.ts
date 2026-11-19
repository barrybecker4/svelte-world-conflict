import { describe, expect, it, vi } from 'vitest';
import { VersionConflictError, mutateGameRecordWithRetry } from 'multiplayer-framework/shared';
import { createInitialState } from '#lib/game/logic/index.js';
import type { GameRecord } from '#lib/game/types.js';
import { applyResignMutation } from './resignMutation';

function fixedRng(): () => number {
    let i = 0;
    const seq = [0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9, 0.15, 0.25, 0.35];
    return () => seq[i++ % seq.length]!;
}

function activeGame(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1000;
    const gameState = createInitialState('csc-resign', fixedRng());
    return {
        gameId: 'csc-resign',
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

describe('applyResignMutation', () => {
    it('completes the game with the opponent as winner', () => {
        const game = activeGame();
        const result = applyResignMutation(game, 0, 2000);
        expect(result).toEqual({ ok: true });
        expect(game.status).toBe('COMPLETED');
        expect(game.gameState.phase).toBe('completed');
        expect(game.gameState.winner).toBe(1);
        expect(game.lastUpdateAt).toBe(2000);
    });

    it('rejects when not in playing phase', () => {
        const game = activeGame();
        game.gameState.phase = 'pawn_replace';
        expect(applyResignMutation(game, 0, 2000)).toEqual({
            ok: false,
            status: 400,
            error: 'Not in playing phase'
        });
    });
});

describe('resign via mutateGameRecordWithRetry', () => {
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
            gameId: 'csc-resign',
            apply: (game, now) => applyResignMutation(game, 0, now)
        });

        expect(outcome.kind).toBe('success');
        expect(saveGame).toHaveBeenCalledTimes(2);
    });
});
