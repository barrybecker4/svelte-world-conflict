import { describe, expect, it, vi } from 'vitest';
import {
    applyLocalGameCheckpoint,
    checkpointLocalGame,
    validateCheckpointLocalBody
} from './checkpointLocalGame';
import { createPlayer } from '#lib/server/api-utils.js';
import type { GameRecord } from '#lib/server/storage/types.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';

function playingState(): WarfrontState {
    return {
        phase: 'playing',
        players: [createPlayer('Host', 0, false)]
    } as WarfrontState;
}

function localActive(): GameRecord {
    return {
        gameId: 'wf_1',
        status: 'ACTIVE',
        playMode: 'local',
        players: [createPlayer('Host', 0, false)],
        createdAt: 1,
        lastUpdateAt: 2,
        gameType: 'AI',
        gameState: { phase: 'playing' } as WarfrontState
    };
}

describe('checkpointLocalGame', () => {
    it('rejects finished gameState', () => {
        expect(
            validateCheckpointLocalBody({ phase: 'finished', players: [] } as unknown as WarfrontState)
                .ok
        ).toBe(false);
    });

    it('updates local ACTIVE games', () => {
        const game = localActive();
        const state = playingState();
        expect(applyLocalGameCheckpoint(game, state)).toEqual({
            kind: 'ok',
            status: 'ACTIVE',
            saved: true
        });
        expect(game.gameState).toBe(state);
    });

    it('saves when checkpointing', async () => {
        const game = localActive();
        const saveGame = vi.fn(async () => {});
        const result = await checkpointLocalGame('wf_1', playingState(), {
            loadGame: vi.fn(async () => game),
            saveGame
        } as never);
        expect(result.kind).toBe('ok');
        expect(saveGame).toHaveBeenCalledOnce();
    });
});
