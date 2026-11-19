import { describe, expect, it, vi } from 'vitest';
import { VersionConflictError, mutateGameRecordWithRetry } from 'multiplayer-framework/shared';
import { applySpookyMove, createInitialState } from '#lib/game/logic/index.js';
import type { GameRecord } from '#lib/game/types.js';
import { applyCollapseMutation } from './collapseMutation';

function collapseReadyGame(): GameRecord {
    let quantumState = createInitialState('qttt-collapse');
    quantumState = applySpookyMove(quantumState, 0, 8);
    quantumState = applySpookyMove(quantumState, 0, 4);
    quantumState = applySpookyMove(quantumState, 8, 4);
    const now = 1000;
    return {
        gameId: 'qttt-collapse',
        status: 'ACTIVE',
        players: [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'B', color: '#0f0', isAI: false }
        ],
        quantumState,
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        currentPlayerSlot: quantumState.currentPlayer
    };
}

describe('applyCollapseMutation', () => {
    it('applies resolver choice', () => {
        const game = collapseReadyGame();
        expect(game.quantumState.phase).toBe('collapse_choice');
        const chooser = game.quantumState.chooserSlot!;
        const result = applyCollapseMutation(game, 0, chooser, 2000);
        expect(result).toEqual({ ok: true });
        expect(game.quantumState.phase).not.toBe('collapse_choice');
        expect(game.lastUpdateAt).toBe(2000);
    });

    it('rejects non-resolver', () => {
        const game = collapseReadyGame();
        const chooser = game.quantumState.chooserSlot!;
        expect(applyCollapseMutation(game, 0, chooser === 0 ? 1 : 0, 2000)).toEqual({
            ok: false,
            status: 400,
            error: 'Only the resolver may choose how the loop settles'
        });
    });
});

describe('collapse via mutateGameRecordWithRetry', () => {
    it('retries after version conflict', async () => {
        const v1 = collapseReadyGame();
        v1.lastUpdateAt = 1000;
        const v2 = collapseReadyGame();
        v2.lastUpdateAt = 2000;
        const chooser = v1.quantumState.chooserSlot!;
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
            gameId: 'qttt-collapse',
            apply: (game, now) => applyCollapseMutation(game, 0, chooser, now)
        });

        expect(outcome.kind).toBe('success');
        expect(saveGame).toHaveBeenCalledTimes(2);
    });
});
