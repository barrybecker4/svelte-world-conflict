import { describe, it, expect, beforeEach } from 'vitest';
import { createNewGameRecord } from '#lib/game/lobby/initialState.js';
import { activateGameFromLobby } from '#lib/game/lobby/startFromLobby.js';
import { stepTurnExpiry, turnExpirySessionKey } from './turnExpiry';

describe('turnExpiry', () => {
    let game = createNewGameRecord('babble-expiry', 'Alice', {
        maxPlayers: 2,
        playMode: 'turn',
        hintsEnabled: false,
        turnSeconds: 60
    });

    beforeEach(() => {
        game = createNewGameRecord('babble-expiry', 'Alice', {
            maxPlayers: 2,
            playMode: 'turn',
            hintsEnabled: false,
            turnSeconds: 60
        });
        game.players[1].name = 'Bob';
        activateGameFromLobby(game, 1_000_000);
    });

    it('builds a session key from slot and deadline', () => {
        expect(turnExpirySessionKey(game)).toBe(
            `${game.babble.currentPlayerSlot}:${game.babble.turnEndsAt}`
        );
    });

    it('schedules reload once when timer hits zero', () => {
        const key = turnExpirySessionKey(game)!;
        const first = stepTurnExpiry(game, { expiredSessionKey: null }, game.babble.turnEndsAt!);
        expect(first.shouldReload).toBe(true);
        expect(first.expiredSessionKey).toBe(key);

        const second = stepTurnExpiry(game, first, game.babble.turnEndsAt!);
        expect(second.shouldReload).toBe(false);
        expect(second.expiredSessionKey).toBe(key);
    });

    it('does not reload while time remains', () => {
        const result = stepTurnExpiry(game, { expiredSessionKey: null }, 1_000_000);
        expect(result.shouldReload).toBe(false);
        expect(result.expiredSessionKey).toBeNull();
    });
});
