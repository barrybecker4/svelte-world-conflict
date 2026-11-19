import { describe, expect, it, vi } from 'vitest';
import {
    applyLocalGameCompletion,
    completeLocalGame,
    validateCompleteLocalBody
} from './completeLocalGame';
import { createPlayer } from '#lib/server/api-utils.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { TankBattleState } from '#lib/game/entities/gameTypes.js';

function finishedState(): TankBattleState {
    return {
        phase: 'finished',
        players: [createPlayer('Host', 0, false)],
        winnerId: 0
    } as TankBattleState;
}

function localActive(): GameRecord {
    return {
        gameId: 'tb_1',
        status: 'ACTIVE',
        playMode: 'local',
        players: [createPlayer('Host', 0, false)],
        createdAt: 1,
        lastUpdateAt: 2,
        gameType: 'AI',
        gameState: { phase: 'playing' } as TankBattleState
    };
}

describe('completeLocalGame', () => {
    it('requires finished gameState', () => {
        expect(validateCompleteLocalBody(undefined)).toEqual({
            ok: false,
            error: 'finished gameState required'
        });
    });

    it('marks local ACTIVE games COMPLETED', () => {
        const game = localActive();
        const state = finishedState();
        expect(applyLocalGameCompletion(game, state)).toEqual({
            kind: 'ok',
            status: 'COMPLETED',
            saved: true
        });
        expect(game.status).toBe('COMPLETED');
    });

    it('rejects room ACTIVE games', () => {
        const game = { ...localActive(), playMode: 'room' as const };
        expect(applyLocalGameCompletion(game, finishedState()).kind).toBe('bad_request');
    });

    it('saves when transitioning to COMPLETED', async () => {
        const game = localActive();
        const saveGame = vi.fn(async () => {});
        const result = await completeLocalGame('tb_1', finishedState(), {
            loadGame: vi.fn(async () => game),
            saveGame
        } as never);
        expect(result).toEqual({ kind: 'ok', status: 'COMPLETED', saved: true });
        expect(saveGame).toHaveBeenCalledOnce();
    });
});
