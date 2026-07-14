import { describe, expect, it } from 'vitest';
import { createNewGameRecord } from '$lib/game/lobby/initialState';
import { activateGameFromLobby } from '$lib/game/lobby/startFromLobby';

function makeGame(id = 'babble-join-1') {
    return createNewGameRecord(id, 'Host', {
        maxPlayers: 3,
        playMode: 'turn',
        hintsEnabled: false,
        turnSeconds: null
    });
}

describe('createNewGameRecord', () => {
    it('creates pending lobby with empty seats', () => {
        const game = makeGame();
        expect(game.status).toBe('PENDING');
        expect(game.players).toHaveLength(3);
        expect(game.players[0].name).toBe('Host');
        expect(game.players[1].name).toBe('');
    });

    it('activates and deals racks', () => {
        const game = makeGame();
        activateGameFromLobby(game, Date.now());
        expect(game.status).toBe('ACTIVE');
        expect(game.babble.racks['0']).toHaveLength(7);
        expect(game.babble.bag.length).toBe(100 - 7);
    });
});
