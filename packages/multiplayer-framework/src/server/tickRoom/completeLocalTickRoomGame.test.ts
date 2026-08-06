import { describe, expect, it, vi } from 'vitest';
import {
    applyLocalTickRoomCompletion,
    completeLocalTickRoomGame,
    validateCompleteLocalTickRoomBody,
    type LocalTickRoomGameRecord
} from './completeLocalTickRoomGame';

type TestState = { phase: string; players: Array<{ name: string }> };

function finishedState(): TestState {
    return { phase: 'finished', players: [{ name: 'Host' }] };
}

function localActive(): LocalTickRoomGameRecord<TestState> {
    return {
        status: 'ACTIVE',
        playMode: 'local',
        players: [{ name: 'Host' }],
        lastUpdateAt: 2,
        gameState: { phase: 'playing', players: [{ name: 'Host' }] }
    };
}

describe('validateCompleteLocalTickRoomBody', () => {
    it('requires finished gameState', () => {
        expect(validateCompleteLocalTickRoomBody(undefined)).toEqual({
            ok: false,
            error: 'finished gameState required'
        });
        expect(validateCompleteLocalTickRoomBody({ phase: 'playing', players: [] })).toEqual({
            ok: false,
            error: 'finished gameState required'
        });
    });
});

describe('applyLocalTickRoomCompletion', () => {
    it('is idempotent for already COMPLETED games', () => {
        const game = { ...localActive(), status: 'COMPLETED' as const };
        expect(applyLocalTickRoomCompletion(game, finishedState())).toEqual({
            kind: 'ok',
            status: 'COMPLETED',
            saved: false
        });
    });

    it('rejects non-local ACTIVE games', () => {
        const game = { ...localActive(), playMode: 'room' as const };
        expect(applyLocalTickRoomCompletion(game, finishedState())).toEqual({
            kind: 'bad_request',
            error: 'Only local ACTIVE games can complete via this endpoint'
        });
    });

    it('marks local ACTIVE games COMPLETED', () => {
        const game = localActive();
        const state = finishedState();
        const result = applyLocalTickRoomCompletion(game, state);
        expect(result).toEqual({ kind: 'ok', status: 'COMPLETED', saved: true });
        expect(game.status).toBe('COMPLETED');
        expect(game.gameState).toBe(state);
    });
});

describe('completeLocalTickRoomGame', () => {
    it('saves when transitioning to COMPLETED', async () => {
        const game = localActive();
        const saveGame = vi.fn(async () => {});
        const storage = {
            loadGame: vi.fn(async () => game),
            saveGame
        };
        const result = await completeLocalTickRoomGame('g1', finishedState(), storage);
        expect(result).toEqual({ kind: 'ok', status: 'COMPLETED', saved: true });
        expect(saveGame).toHaveBeenCalledOnce();
    });

    it('does not save when already COMPLETED', async () => {
        const saveGame = vi.fn(async () => {});
        const storage = {
            loadGame: vi.fn(async () => ({ ...localActive(), status: 'COMPLETED' as const })),
            saveGame
        };
        const result = await completeLocalTickRoomGame('g1', finishedState(), storage);
        expect(result).toEqual({ kind: 'ok', status: 'COMPLETED', saved: false });
        expect(saveGame).not.toHaveBeenCalled();
    });

    it('returns not_found when missing', async () => {
        const storage = {
            loadGame: vi.fn(async () => null),
            saveGame: vi.fn(async () => {})
        };
        expect(await completeLocalTickRoomGame('g1', finishedState(), storage)).toEqual({
            kind: 'not_found'
        });
    });
});
