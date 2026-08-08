import { describe, expect, it, vi } from 'vitest';
import type { LocalTickRoomGameRecord } from './completeLocalTickRoomGame';
import {
    applyLocalTickRoomCheckpoint,
    checkpointLocalTickRoomGame,
    validateCheckpointLocalTickRoomBody
} from './checkpointLocalTickRoomGame';

type TestState = { phase: string; players: Array<{ name: string }>; tick: number };

function playingState(tick = 5): TestState {
    return { phase: 'playing', players: [{ name: 'Host' }], tick };
}

function localActive(): LocalTickRoomGameRecord<TestState> {
    return {
        status: 'ACTIVE',
        playMode: 'local',
        players: [{ name: 'Host' }],
        lastUpdateAt: 2,
        gameState: { phase: 'playing', players: [{ name: 'Host' }], tick: 0 }
    };
}

describe('validateCheckpointLocalTickRoomBody', () => {
    it('requires non-finished gameState', () => {
        expect(validateCheckpointLocalTickRoomBody(undefined)).toEqual({
            ok: false,
            error: 'active gameState required'
        });
        expect(
            validateCheckpointLocalTickRoomBody({ phase: 'finished', players: [], tick: 1 })
        ).toEqual({
            ok: false,
            error: 'Use complete for finished games'
        });
    });

    it('accepts active phases', () => {
        const state = playingState();
        expect(validateCheckpointLocalTickRoomBody(state)).toEqual({ ok: true, gameState: state });
    });
});

describe('applyLocalTickRoomCheckpoint', () => {
    it('is a no-op for already COMPLETED games', () => {
        const game = { ...localActive(), status: 'COMPLETED' as const };
        expect(applyLocalTickRoomCheckpoint(game, playingState())).toEqual({
            kind: 'ok',
            status: 'COMPLETED',
            saved: false
        });
    });

    it('rejects non-local ACTIVE games', () => {
        const game = { ...localActive(), playMode: 'room' as const };
        expect(applyLocalTickRoomCheckpoint(game, playingState())).toEqual({
            kind: 'bad_request',
            error: 'Only local ACTIVE games can checkpoint via this endpoint'
        });
    });

    it('updates local ACTIVE gameState in place', () => {
        const game = localActive();
        const state = playingState(42);
        const result = applyLocalTickRoomCheckpoint(game, state);
        expect(result).toEqual({ kind: 'ok', status: 'ACTIVE', saved: true });
        expect(game.gameState).toBe(state);
        expect(game.lastUpdateAt).toBeGreaterThan(2);
    });
});

describe('checkpointLocalTickRoomGame', () => {
    it('saves when checkpointing ACTIVE local games', async () => {
        const game = localActive();
        const saveGame = vi.fn(async () => {});
        const storage = {
            loadGame: vi.fn(async () => game),
            saveGame
        };
        const result = await checkpointLocalTickRoomGame('g1', playingState(9), storage);
        expect(result).toEqual({ kind: 'ok', status: 'ACTIVE', saved: true });
        expect(saveGame).toHaveBeenCalledOnce();
        expect(game.gameState?.tick).toBe(9);
    });

    it('does not save when already COMPLETED', async () => {
        const saveGame = vi.fn(async () => {});
        const storage = {
            loadGame: vi.fn(async () => ({ ...localActive(), status: 'COMPLETED' as const })),
            saveGame
        };
        const result = await checkpointLocalTickRoomGame('g1', playingState(), storage);
        expect(result).toEqual({ kind: 'ok', status: 'COMPLETED', saved: false });
        expect(saveGame).not.toHaveBeenCalled();
    });

    it('returns not_found when missing', async () => {
        const storage = {
            loadGame: vi.fn(async () => null),
            saveGame: vi.fn(async () => {})
        };
        expect(await checkpointLocalTickRoomGame('g1', playingState(), storage)).toEqual({
            kind: 'not_found'
        });
    });
});
