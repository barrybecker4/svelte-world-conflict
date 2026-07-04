import { describe, it, expect } from 'vitest';
import { createNewGameRecord } from '$lib/game/initialState';
import { activateGameFromLobby } from '$lib/game/startFromLobby';
import { PLAYER_COLORS } from '$lib/game/constants';
import { resolveGameLoad } from './resolveGameLoad';

const defaultSettings = {
    playMode: 'competitive' as const,
    difficulty: 'easy' as const,
    gridSize: 9 as const,
    allowValidation: true,
    allowPencilMarks: true
};

describe('resolveGameLoad', () => {
    const pending = createNewGameRecord('sudoku-pending', 'Host', 2, PLAYER_COLORS, defaultSettings);
    const active = createNewGameRecord('sudoku-active', 'Host', 2, PLAYER_COLORS, defaultSettings);
    activateGameFromLobby(active, Date.now());
    const completed = { ...active, status: 'COMPLETED' as const };

    it('loads pending games into waiting with poll', () => {
        expect(resolveGameLoad({ data: pending, slotIndex: 0, currentUiPhase: 'loading', silent: false })).toEqual({
            kind: 'loaded',
            game: pending,
            slotIndex: 0,
            uiPhase: 'waiting',
            pollMode: 'waiting'
        });
    });

    it('skips pending regression while playing silently', () => {
        expect(
            resolveGameLoad({ data: pending, slotIndex: 0, currentUiPhase: 'playing', silent: true })
        ).toEqual({ kind: 'skip' });
    });

    it('loads active and completed games', () => {
        expect(resolveGameLoad({ data: active, slotIndex: 0, currentUiPhase: 'waiting', silent: true })).toEqual({
            kind: 'loaded',
            game: active,
            slotIndex: 0,
            uiPhase: 'playing',
            pollMode: 'playing'
        });
        expect(resolveGameLoad({ data: completed, slotIndex: 0, currentUiPhase: 'playing', silent: true })).toEqual({
            kind: 'loaded',
            game: completed,
            slotIndex: 0,
            uiPhase: 'completed',
            pollMode: 'none'
        });
    });

    it('returns error for unexpected status when not silent', () => {
        const weird = { ...pending, status: 'UNKNOWN' as 'PENDING' };
        expect(resolveGameLoad({ data: weird, slotIndex: 0, currentUiPhase: 'loading', silent: false })).toEqual({
            kind: 'error',
            message: 'Unexpected status: UNKNOWN'
        });
    });
});
