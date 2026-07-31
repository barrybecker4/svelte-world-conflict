import { describe, expect, it, beforeEach } from 'vitest';
import { setDictionaryForTests } from '../dictionary';
import { createNewGameRecord } from '../lobby/initialState';
import { activateGameFromLobby } from '../lobby/startFromLobby';
import { applyPass, applyPlace } from './apply';
import { shouldEndAfterPass, shouldEndWhenNoLegalPlays } from './endgame';
import { createTile, resetTileSeqForTests, createEmptyBoard } from '../board/tiles';
import { CENTER } from '../constants';

describe('async end conditions', () => {
    beforeEach(() => {
        setDictionaryForTests(['HI', 'HIT', 'IT']);
        resetTileSeqForTests();
    });

    it('ends when every named seat has passed', () => {
        const game = createNewGameRecord('babble-async-2p', 'Alice', {
            maxPlayers: 2,
            playMode: 'async',
            hintsEnabled: false,
            turnSeconds: null
        });
        game.players[1].name = 'Bob';
        activateGameFromLobby(game, 1000);

        expect(applyPass(game, 0, 2000).ok).toBe(true);
        expect(game.status).toBe('ACTIVE');
        expect(shouldEndAfterPass(game)).toBe(false);

        expect(applyPass(game, 1, 3000).ok).toBe(true);
        expect(game.status).toBe('COMPLETED');
        expect(game.babble.endSummary?.reason).toBe('consecutive_passes');
    });

    it('ends even when pass slots arrive as numeric strings', () => {
        const game = createNewGameRecord('babble-async-str', 'Alice', {
            maxPlayers: 2,
            playMode: 'async',
            hintsEnabled: false,
            turnSeconds: null
        });
        game.players[1].name = 'Bob';
        activateGameFromLobby(game, 1000);

        expect(applyPass(game, '0' as unknown as number, 2000).ok).toBe(true);
        expect(applyPass(game, '1' as unknown as number, 3000).ok).toBe(true);
        expect(game.babble.passedSinceLastPlay).toEqual([0, 1]);
        expect(game.status).toBe('COMPLETED');
    });

    it('ends when bag is empty and no seat has a legal play', () => {
        const game = createNewGameRecord('babble-no-moves', 'Alice', {
            maxPlayers: 2,
            playMode: 'async',
            hintsEnabled: false,
            turnSeconds: null
        });
        game.players[1].name = 'Bob';
        activateGameFromLobby(game, 1000);

        game.babble.board = createEmptyBoard();
        game.babble.board[CENTER][CENTER] = {
            letter: 'H',
            isBlank: false,
            tileId: 'seed-h'
        };
        game.babble.board[CENTER][CENTER + 1] = {
            letter: 'I',
            isBlank: false,
            tileId: 'seed-i'
        };
        game.babble.bag = [];
        game.babble.racks['0'] = [createTile('Q'), createTile('Z')];
        game.babble.racks['1'] = [createTile('X'), createTile('J')];
        game.babble.scores['0'] = 10;
        game.babble.scores['1'] = 12;

        expect(shouldEndWhenNoLegalPlays(game)).toBe(true);
        expect(applyPass(game, 0, 2000).ok).toBe(true);
        expect(game.status).toBe('COMPLETED');
        expect(game.babble.endSummary?.reason).toBe('no_legal_plays');
    });

    it('solo pass still ends via consecutive_passes when a legal play remains', () => {
        const game = createNewGameRecord('babble-still-moves', 'Alice', {
            maxPlayers: 1,
            playMode: 'async',
            hintsEnabled: false,
            turnSeconds: null
        });
        activateGameFromLobby(game, 1000);
        game.babble.board = createEmptyBoard();
        game.babble.bag = [];
        game.babble.racks['0'] = [createTile('H'), createTile('I')];

        expect(shouldEndWhenNoLegalPlays(game)).toBe(false);
        expect(applyPass(game, 0, 2000).ok).toBe(true);
        expect(game.status).toBe('COMPLETED');
        expect(game.babble.endSummary?.reason).toBe('consecutive_passes');
    });

    it('going out still wins over no-legal-plays after a clearing place', () => {
        const game = createNewGameRecord('babble-place-stuck', 'Alice', {
            maxPlayers: 2,
            playMode: 'async',
            hintsEnabled: false,
            turnSeconds: null
        });
        game.players[1].name = 'Bob';
        activateGameFromLobby(game, 1000);
        game.babble.board = createEmptyBoard();
        game.babble.bag = [];
        const h = createTile('H');
        const i = createTile('I');
        game.babble.racks['0'] = [h, i];
        game.babble.racks['1'] = [createTile('Q'), createTile('Z')];
        game.babble.scores['0'] = 5;
        game.babble.scores['1'] = 5;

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
        expect(game.status).toBe('COMPLETED');
        expect(game.babble.endSummary?.reason).toBe('went_out');
    });
});
