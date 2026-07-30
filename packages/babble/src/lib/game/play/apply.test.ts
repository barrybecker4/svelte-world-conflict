import { describe, expect, it, beforeEach } from 'vitest';
import { setDictionaryForTests } from '../dictionary';
import { createNewGameRecord } from '../lobby/initialState';
import { activateGameFromLobby } from '../lobby/startFromLobby';
import { applyExchange, applyPass, applyPlace, applyTurnTimeoutPass } from './apply';
import { createTile, resetTileSeqForTests } from '../board/tiles';
import { CENTER } from '../constants';

describe('play mutations', () => {
    beforeEach(() => {
        setDictionaryForTests(['HI', 'HIT', 'IT']);
        resetTileSeqForTests();
    });

    it('rejects place when not your turn', () => {
        const game = createNewGameRecord('babble-turn', 'Alice', {
            maxPlayers: 2,
            playMode: 'turn',
            hintsEnabled: false,
            turnSeconds: null
        });
        game.players[1].name = 'Bob';
        activateGameFromLobby(game, 1000);
        game.babble.racks['1'] = [createTile('H'), createTile('I')];
        const h = game.babble.racks['1'][0];
        const i = game.babble.racks['1'][1];
        const result = applyPlace(
            game,
            1,
            [
                { row: CENTER, col: CENTER, tileId: h.id },
                { row: CENTER, col: CENTER + 1, tileId: i.id }
            ],
            2000
        );
        expect(result.ok).toBe(false);
        if (!result.ok) expect(result.reason).toContain('turn');
    });

    it('exchanges rack tiles with the bag', () => {
        const game = createNewGameRecord('babble-ex', 'Alice', {
            maxPlayers: 1,
            playMode: 'async',
            hintsEnabled: false,
            turnSeconds: null
        });
        activateGameFromLobby(game, 1000);
        const beforeBag = game.babble.bag.length;
        game.babble.racks['0'] = [createTile('X'), createTile('Y')];
        const ids = game.babble.racks['0'].map(t => t.id);
        const result = applyExchange(game, 0, ids, 2000);
        expect(result.ok).toBe(true);
        expect(game.babble.racks['0']).toHaveLength(2);
        expect(game.babble.bag.length).toBe(beforeBag);
        expect(game.babble.moveHistory.at(-1)?.kind).toBe('exchange');
    });

    it('ends async game when every named seat has passed since last play', () => {
        const game = createNewGameRecord('babble-async-end', 'Alice', {
            maxPlayers: 1,
            playMode: 'async',
            hintsEnabled: false,
            turnSeconds: null
        });
        activateGameFromLobby(game, 1000);
        expect(applyPass(game, 0, 2000).ok).toBe(true);
        expect(game.status).toBe('COMPLETED');
        expect(game.babble.winners).toEqual([0]);
    });

    it('timeout pass advances turn when timer expired', () => {
        const game = createNewGameRecord('babble-to', 'Alice', {
            maxPlayers: 2,
            playMode: 'turn',
            hintsEnabled: false,
            turnSeconds: 60
        });
        game.players[1].name = 'Bob';
        activateGameFromLobby(game, 1000);
        expect(game.babble.turnEndsAt).toBe(1000 + 60_000);
        expect(game.babble.currentPlayerSlot).toBe(0);
        const outcome = applyTurnTimeoutPass(game, 1000 + 60_000);
        expect(outcome?.ok).toBe(true);
        expect(game.babble.currentPlayerSlot).toBe(1);
        expect(game.status).toBe('ACTIVE');
        expect(game.babble.consecutivePasses).toBe(1);
    });

    it('timeout does nothing before expiry', () => {
        const game = createNewGameRecord('babble-to2', 'Alice', {
            maxPlayers: 2,
            playMode: 'turn',
            hintsEnabled: false,
            turnSeconds: 60
        });
        game.players[1].name = 'Bob';
        activateGameFromLobby(game, 1000);
        expect(applyTurnTimeoutPass(game, 1000 + 1000)).toBeNull();
        expect(game.babble.currentPlayerSlot).toBe(0);
    });
});
