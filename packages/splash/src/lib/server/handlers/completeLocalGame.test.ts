import { describe, expect, it, vi } from 'vitest';
import {
    applyLocalGameCompletion,
    completeLocalGame,
    validateCompleteLocalBody
} from './completeLocalGame';
import { createPlayer } from '#lib/server/api/index.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { SplashState } from '#lib/game/entities/gameTypes.js';

function finishedState(): SplashState {
    return {
        phase: 'finished',
        players: [createPlayer('Host', 0, false)],
        winnerSlotIndices: [0]
    } as SplashState;
}

function localActive(): GameRecord {
    return {
        gameId: 'sp_1',
        status: 'ACTIVE',
        playMode: 'local',
        players: [createPlayer('Host', 0, false)],
        createdAt: 1,
        lastUpdateAt: 2,
        gameType: 'AI',
        gameState: { phase: 'playing' } as SplashState
    };
}

describe('completeLocalGame', () => {
    it('requires finished gameState', () => {
        expect(validateCompleteLocalBody(undefined).ok).toBe(false);
    });

    it('marks local ACTIVE games COMPLETED', () => {
        const game = localActive();
        expect(applyLocalGameCompletion(game, finishedState())).toEqual({
            kind: 'ok',
            status: 'COMPLETED',
            saved: true
        });
        expect(game.status).toBe('COMPLETED');
    });

    it('saves when transitioning', async () => {
        const game = localActive();
        const saveGame = vi.fn(async () => {});
        const result = await completeLocalGame('sp_1', finishedState(), {
            loadGame: vi.fn(async () => game),
            saveGame
        } as never);
        expect(result.kind).toBe('ok');
        expect(saveGame).toHaveBeenCalledOnce();
    });
});
