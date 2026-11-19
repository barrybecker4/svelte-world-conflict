import { describe, expect, it, vi } from 'vitest';
import { VersionConflictError, mutateGameRecordWithRetry } from 'multiplayer-framework/shared';
import { createInitialState } from '#lib/game/logic/index.js';
import type { GameRecord } from '#lib/game/types.js';
import { applySpookyMoveMutation } from './moveMutation';

function activeGame(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1000;
    return {
        gameId: 'qttt-move',
        status: 'ACTIVE',
        players: [
            { slotIndex: 0, name: 'A', color: '#f00', isAI: false },
            { slotIndex: 1, name: 'B', color: '#0f0', isAI: false }
        ],
        quantumState: createInitialState('qttt-move'),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        currentPlayerSlot: 0,
        ...overrides
    };
}

describe('applySpookyMoveMutation', () => {
    it('places a spooky link and advances turn', () => {
        const game = activeGame();
        const result = applySpookyMoveMutation(game, 0, 1, 0, 2000);
        expect(result).toEqual({ ok: true });
        expect(game.quantumState.currentPlayer).toBe(1);
        expect(game.lastUpdateAt).toBe(2000);
    });

    it('rejects wrong turn', () => {
        const game = activeGame();
        expect(applySpookyMoveMutation(game, 0, 1, 1, 2000)).toEqual({
            ok: false,
            status: 400,
            error: 'Not your turn'
        });
    });
});

describe('spooky move via mutateGameRecordWithRetry', () => {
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
            gameId: 'qttt-move',
            apply: (game, now) => applySpookyMoveMutation(game, 0, 1, 0, now)
        });

        expect(outcome.kind).toBe('success');
        expect(loadGame).toHaveBeenCalledTimes(2);
        expect(saveGame).toHaveBeenCalledTimes(2);
    });
});
