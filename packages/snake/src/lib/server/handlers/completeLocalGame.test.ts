import { describe, expect, it, vi } from 'vitest';
import {
    applyLocalGameCompletion,
    completeLocalGame,
    validateCompleteLocalBody
} from './completeLocalGame';
import { createPlayer } from '#lib/server/api/index.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { SnakeState } from '#lib/game/entities/gameTypes.js';

function finishedState(): SnakeState {
    return {
        phase: 'finished',
        players: [createPlayer('Host', 0, false)],
        matchWinnerIds: [0]
    } as SnakeState;
}

function localActive(): GameRecord {
    return {
        gameId: 'sn_1',
        status: 'ACTIVE',
        playMode: 'local',
        players: [createPlayer('Host', 0, false)],
        createdAt: 1,
        lastUpdateAt: 2,
        gameType: 'AI',
        gameState: { phase: 'playing' } as SnakeState
    };
}

describe('validateCompleteLocalBody', () => {
    it('requires finished gameState', () => {
        expect(validateCompleteLocalBody(undefined)).toEqual({
            ok: false,
            error: 'finished gameState required'
        });
        expect(validateCompleteLocalBody({ phase: 'playing' } as SnakeState)).toEqual({
            ok: false,
            error: 'finished gameState required'
        });
    });
});

describe('applyLocalGameCompletion', () => {
    it('is idempotent for already COMPLETED games', () => {
        const game = { ...localActive(), status: 'COMPLETED' as const };
        expect(applyLocalGameCompletion(game, finishedState())).toEqual({
            kind: 'ok',
            status: 'COMPLETED',
            saved: false
        });
    });

    it('rejects non-local ACTIVE games', () => {
        const game = { ...localActive(), playMode: 'room' as const };
        expect(applyLocalGameCompletion(game, finishedState())).toEqual({
            kind: 'bad_request',
            error: 'Only local ACTIVE games can complete via this endpoint'
        });
    });

    it('marks local ACTIVE games COMPLETED', () => {
        const game = localActive();
        const state = finishedState();
        const result = applyLocalGameCompletion(game, state);
        expect(result).toEqual({ kind: 'ok', status: 'COMPLETED', saved: true });
        expect(game.status).toBe('COMPLETED');
        expect(game.gameState).toBe(state);
    });
});

describe('completeLocalGame', () => {
    it('saves when transitioning to COMPLETED', async () => {
        const game = localActive();
        const saveGame = vi.fn(async () => {});
        const storage = {
            loadGame: vi.fn(async () => game),
            saveGame
        };
        const result = await completeLocalGame('sn_1', finishedState(), storage as never);
        expect(result).toEqual({ kind: 'ok', status: 'COMPLETED', saved: true });
        expect(saveGame).toHaveBeenCalledOnce();
    });

    it('does not save when already COMPLETED', async () => {
        const saveGame = vi.fn(async () => {});
        const storage = {
            loadGame: vi.fn(async () => ({ ...localActive(), status: 'COMPLETED' as const })),
            saveGame
        };
        const result = await completeLocalGame('sn_1', finishedState(), storage as never);
        expect(result).toEqual({ kind: 'ok', status: 'COMPLETED', saved: false });
        expect(saveGame).not.toHaveBeenCalled();
    });
});
