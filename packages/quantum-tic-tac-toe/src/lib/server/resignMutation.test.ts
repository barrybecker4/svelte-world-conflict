import { describe, expect, it, vi } from 'vitest';
import { VersionConflictError, mutateGameRecordWithRetry } from 'multiplayer-framework/shared';
import { createInitialState } from '#lib/game/logic/index.js';
import type { GameRecord } from '#lib/game/types.js';
import { applyResignMutation } from './resignMutation';

function activeGame(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1000;
    return {
        gameId: 'qttt-resign',
        status: 'ACTIVE',
        players: [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'B', color: '#0f0', isAI: false }
        ],
        quantumState: createInitialState('qttt-resign'),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        currentPlayerSlot: 0,
        ...overrides
    };
}

describe('applyResignMutation', () => {
    it('completes with opponent as winner', () => {
        const game = activeGame();
        expect(applyResignMutation(game, 0, 2000)).toEqual({ ok: true });
        expect(game.status).toBe('COMPLETED');
        expect(game.endReason).toBe('RESIGNATION');
        expect(game.quantumState.winner).toBe(1);
        expect(game.lastUpdateAt).toBe(2000);
    });

    it('rejects when not active', () => {
        const game = activeGame({ status: 'PENDING' });
        expect(applyResignMutation(game, 0, 2000)).toEqual({
            ok: false,
            status: 400,
            error: 'Game is not in progress'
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
            gameId: 'qttt-resign',
            apply: (game, now) => applyResignMutation(game, 1, now)
        });

        expect(outcome.kind).toBe('success');
        if (outcome.kind === 'success') {
            expect(outcome.game.quantumState.winner).toBe(0);
        }
        expect(saveGame).toHaveBeenCalledTimes(2);
    });
});
