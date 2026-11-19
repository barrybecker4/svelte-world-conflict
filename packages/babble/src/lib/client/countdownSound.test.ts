import { describe, it, expect, beforeEach } from 'vitest';
import { createNewGameRecord } from '#lib/game/lobby/initialState.js';
import { activateGameFromLobby } from '#lib/game/lobby/startFromLobby.js';
import {
    INITIAL_COUNTDOWN_SOUND_STATE,
    babbleCountdownSessionKey,
    stepBabbleCountdownSound
} from './countdownSound';

describe('countdownSound', () => {
    let game = createNewGameRecord('babble-sound', 'Alice', {
        maxPlayers: 2,
        playMode: 'turn',
        hintsEnabled: false,
        turnSeconds: 60
    });

    beforeEach(() => {
        game = createNewGameRecord('babble-sound', 'Alice', {
            maxPlayers: 2,
            playMode: 'turn',
            hintsEnabled: false,
            turnSeconds: 60
        });
        game.players[1].name = 'Bob';
        activateGameFromLobby(game, 1_000_000);
    });

    it('builds a stable session key', () => {
        expect(babbleCountdownSessionKey(game)).toBe(
            `${game.babble.currentPlayerSlot}:${game.babble.turnEndsAt}`
        );
    });

    it('plays tick sounds in the warning window for the active local player', () => {
        game.babble.turnEndsAt = 1_000_005;
        const result = stepBabbleCountdownSound(INITIAL_COUNTDOWN_SOUND_STATE, {
            currentTick: 1,
            game,
            uiPhase: 'playing',
            mySlotIndex: 0,
            now: 1_000_000
        });
        expect(result.action).toBe('tick');
    });

    it('does not tick for a spectator when it is not their turn', () => {
        game.babble.turnEndsAt = 1_000_005;
        const result = stepBabbleCountdownSound(INITIAL_COUNTDOWN_SOUND_STATE, {
            currentTick: 1,
            game,
            uiPhase: 'playing',
            mySlotIndex: 1,
            now: 1_000_000
        });
        expect(result.action).toBeNull();
    });

    it('plays time-up once when countdown reaches zero', () => {
        game.babble.turnEndsAt = 1_000_000;
        const armed = stepBabbleCountdownSound(INITIAL_COUNTDOWN_SOUND_STATE, {
            currentTick: 1,
            game,
            uiPhase: 'playing',
            mySlotIndex: 0,
            now: 999_994
        });
        const done = stepBabbleCountdownSound(armed.state, {
            currentTick: 2,
            game,
            uiPhase: 'playing',
            mySlotIndex: 0,
            now: 1_000_000
        });
        expect(done.action).toBe('timeUp');
    });

    it('resets outside playing phase', () => {
        const result = stepBabbleCountdownSound(INITIAL_COUNTDOWN_SOUND_STATE, {
            currentTick: 1,
            game,
            uiPhase: 'waiting',
            mySlotIndex: 0,
            now: 1_000_000
        });
        expect(result.state).toEqual(INITIAL_COUNTDOWN_SOUND_STATE);
        expect(result.action).toBeNull();
    });
});
