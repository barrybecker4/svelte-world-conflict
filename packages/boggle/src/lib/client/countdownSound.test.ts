import { describe, it, expect } from 'vitest';
import { createNewGameRecord } from '$lib/game/initialState';
import { activateGameFromLobby } from '$lib/game/startFromLobby';
import { PLAYER_COLORS } from '$lib/game/constants';
import {
    INITIAL_COUNTDOWN_SOUND_STATE,
    boggleCountdownSessionKey,
    stepBoggleCountdownSound
} from './countdownSound';

describe('countdownSound', () => {
    const game = createNewGameRecord('boggle-sound', 'Host', 2, PLAYER_COLORS, 60_000);
    activateGameFromLobby(game, 1_000_000);

    it('builds a stable session key', () => {
        expect(boggleCountdownSessionKey(game)).toBe(`PLAYING:${game.boggle.phaseEndsAt}`);
    });

    it('plays tick sounds in the warning window', () => {
        game.boggle.phaseEndsAt = 1_000_005;
        const result = stepBoggleCountdownSound(INITIAL_COUNTDOWN_SOUND_STATE, {
            currentTick: 1,
            game,
            uiPhase: 'playing',
            now: 1_000_000
        });
        expect(result.action).toBe('tick');
    });

    it('plays time-up once when countdown reaches zero', () => {
        game.boggle.phaseEndsAt = 1_000_000;
        const armed = stepBoggleCountdownSound(INITIAL_COUNTDOWN_SOUND_STATE, {
            currentTick: 1,
            game,
            uiPhase: 'playing',
            now: 999_994
        });
        const done = stepBoggleCountdownSound(armed.state, {
            currentTick: 2,
            game,
            uiPhase: 'playing',
            now: 1_000_000
        });
        expect(done.action).toBe('timeUp');
    });

    it('resets outside playing phase', () => {
        const result = stepBoggleCountdownSound(INITIAL_COUNTDOWN_SOUND_STATE, {
            currentTick: 1,
            game,
            uiPhase: 'waiting',
            now: 1_000_000
        });
        expect(result.state).toEqual(INITIAL_COUNTDOWN_SOUND_STATE);
        expect(result.action).toBeNull();
    });
});
