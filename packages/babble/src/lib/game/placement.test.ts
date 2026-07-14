import { describe, expect, it, beforeEach } from 'vitest';
import { resolveCreateGameOptions } from './lobby/gameOptions';
import { setDictionaryForTests } from './dictionary';
import { createNewGameRecord } from './lobby/initialState';
import { activateGameFromLobby } from './lobby/startFromLobby';
import { applyPlace, applyPass } from './play/apply';
import { resetTileSeqForTests, createTile } from './board/tiles';
import { redactGameForSlot } from './redact';
import { CENTER } from './constants';

describe('resolveCreateGameOptions', () => {
    it('forces async for solo', () => {
        const opts = resolveCreateGameOptions({ maxPlayers: 1, playMode: 'turn' });
        expect(opts.maxPlayers).toBe(1);
        expect(opts.playMode).toBe('async');
        expect(opts.turnSeconds).toBeNull();
    });

    it('clamps turn seconds', () => {
        const opts = resolveCreateGameOptions({
            maxPlayers: 2,
            playMode: 'turn',
            turnSeconds: 9999
        });
        expect(opts.turnSeconds).toBe(600);
    });
});

describe('placement and play', () => {
    beforeEach(() => {
        setDictionaryForTests(['HI', 'HIT', 'IT', 'CAT', 'AT']);
        resetTileSeqForTests();
    });

    it('places first word through center', () => {
        const game = createNewGameRecord('babble-t1', 'Alice', {
            maxPlayers: 1,
            playMode: 'async',
            hintsEnabled: false,
            turnSeconds: null
        });
        activateGameFromLobby(game, 1000);
        game.babble.racks['0'] = [createTile('H'), createTile('I')];
        const h = game.babble.racks['0'][0];
        const i = game.babble.racks['0'][1];

        const result = applyPlace(
            game,
            0,
            [
                { row: CENTER, col: CENTER, tileId: h.id },
                { row: CENTER, col: CENTER + 1, tileId: i.id }
            ],
            2000
        );
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.game.babble.board[CENTER][CENTER].letter).toBe('H');
            expect(result.game.babble.scores['0']).toBeGreaterThan(0);
        }
    });

    it('rejects unknown words with message', () => {
        setDictionaryForTests(['HI']);
        const game = createNewGameRecord('babble-t2', 'Alice', {
            maxPlayers: 1,
            playMode: 'async',
            hintsEnabled: false,
            turnSeconds: null
        });
        activateGameFromLobby(game, 1000);
        game.babble.racks['0'] = [createTile('X'), createTile('Y')];
        const x = game.babble.racks['0'][0];
        const y = game.babble.racks['0'][1];
        const result = applyPlace(
            game,
            0,
            [
                { row: CENTER, col: CENTER, tileId: x.id },
                { row: CENTER, col: CENTER + 1, tileId: y.id }
            ],
            2000
        );
        expect(result.ok).toBe(false);
        if (!result.ok) {
            expect(result.reason).toContain('Invalid word');
            expect(result.invalidWords).toContain('XY');
        }
    });

    it('ends after consecutive passes in turn mode', () => {
        const game = createNewGameRecord('babble-t3', 'Alice', {
            maxPlayers: 2,
            playMode: 'turn',
            hintsEnabled: false,
            turnSeconds: null
        });
        game.players[1].name = 'Bob';
        activateGameFromLobby(game, 1000);
        expect(applyPass(game, 0, 2000).ok).toBe(true);
        expect(applyPass(game, 1, 3000).ok).toBe(true);
        expect(game.status).toBe('COMPLETED');
    });
});

describe('redact', () => {
    it('hides other racks', () => {
        const game = createNewGameRecord('babble-t4', 'Alice', {
            maxPlayers: 2,
            playMode: 'turn',
            hintsEnabled: false,
            turnSeconds: null
        });
        game.players[1].name = 'Bob';
        activateGameFromLobby(game, 1000);
        const for0 = redactGameForSlot(game, 0);
        expect(for0.babble.racks['0'][0].letter).not.toBe('?');
        expect(for0.babble.racks['1'][0].letter).toBe('?');
    });

    it('hides all racks when forSlot is null', () => {
        const game = createNewGameRecord('babble-t5', 'Alice', {
            maxPlayers: 1,
            playMode: 'async',
            hintsEnabled: false,
            turnSeconds: null
        });
        activateGameFromLobby(game, 1000);
        const wire = redactGameForSlot(game, null);
        expect(wire.babble.racks['0'][0].letter).toBe('?');
        expect(wire.babble.bag[0].letter).toBe('?');
    });
});
