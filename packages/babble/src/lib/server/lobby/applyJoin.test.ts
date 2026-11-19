import { describe, expect, it } from 'vitest';
import { createNewGameRecord } from '#lib/game/lobby/initialState.js';
import { activateGameFromLobby } from '#lib/game/lobby/startFromLobby.js';
import { applyJoin } from './applyJoin';

function makeGame(id = 'babble-join-1', maxPlayers = 3) {
    return createNewGameRecord(id, 'Host', {
        maxPlayers,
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

describe('applyJoin', () => {
    it('fills an empty seat with name and color', () => {
        const game = makeGame();
        const player = applyJoin(game, 'Alice', 1);
        expect(player.name).toBe('Alice');
        expect(player.slotIndex).toBe(1);
        expect(player.isAI).toBe(false);
        expect(game.players[1]).toEqual(player);
        expect(game.status).toBe('PENDING');
    });

    it('auto-activates when the lobby is full', () => {
        const game = makeGame('full', 2);
        applyJoin(game, 'Bob', 1);
        expect(game.status).toBe('ACTIVE');
        expect(game.babble.racks['0']).toHaveLength(7);
        expect(game.babble.racks['1']).toHaveLength(7);
        expect(game.babble.bag.length).toBe(100 - 14);
    });
});
