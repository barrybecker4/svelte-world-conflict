import { describe, expect, it, beforeEach } from 'vitest';
import { setDictionaryForTests } from '../dictionary';
import { createNewGameRecord } from '../lobby/initialState';
import { activateGameFromLobby } from '../lobby/startFromLobby';
import { applyPass, applyPlace, applyTurnTimeoutPass } from './apply';
import { applyEndgameScoring } from './endgame';
import { createTile, resetTileSeqForTests } from '../board/tiles';
import { CENTER } from '../constants';
import { describeEndReason, formatWinnerHeadline } from '../endgameSummary';

describe('endgame scoring', () => {
    beforeEach(() => {
        setDictionaryForTests(['HI', 'HIT', 'IT']);
        resetTileSeqForTests();
    });

    it('transfers leftover rack values to the player who goes out', () => {
        const game = createNewGameRecord('babble-out', 'Alice', {
            maxPlayers: 2,
            playMode: 'turn',
            hintsEnabled: false,
            turnSeconds: null
        });
        game.players[1].name = 'Bob';
        activateGameFromLobby(game, 1000);
        game.babble.bag = [];
        game.babble.scores['0'] = 40;
        game.babble.scores['1'] = 30;
        game.babble.racks['0'] = [];
        game.babble.racks['1'] = [createTile('Q'), createTile('A')]; // 10 + 1

        applyEndgameScoring(game);

        expect(game.status).toBe('COMPLETED');
        expect(game.babble.scores['0']).toBe(51);
        expect(game.babble.scores['1']).toBe(19);
        expect(game.babble.winners).toEqual([0]);
        expect(game.babble.endSummary?.reason).toBe('went_out');
        expect(game.babble.endSummary?.wentOutSlot).toBe(0);
        expect(game.babble.endSummary?.adjustments).toEqual(
            expect.arrayContaining([
                expect.objectContaining({
                    slotIndex: 0,
                    scoreDelta: 11,
                    scoreBefore: 40,
                    scoreAfter: 51
                }),
                expect.objectContaining({
                    slotIndex: 1,
                    rackPoints: 11,
                    scoreDelta: -11,
                    rackLetters: ['Q', 'A']
                })
            ])
        );
    });

    it('subtracts leftover racks for all players when ending by passes', () => {
        const game = createNewGameRecord('babble-pass-end', 'Alice', {
            maxPlayers: 2,
            playMode: 'turn',
            hintsEnabled: false,
            turnSeconds: null
        });
        game.players[1].name = 'Bob';
        activateGameFromLobby(game, 1000);
        game.babble.scores['0'] = 5;
        game.babble.scores['1'] = 20;
        game.babble.racks['0'] = [createTile('Z'), createTile('X')]; // 10 + 8 = 18 → negative
        game.babble.racks['1'] = [createTile('A')];

        expect(applyPass(game, 0, 2000).ok).toBe(true);
        expect(applyPass(game, 1, 3000).ok).toBe(true);

        expect(game.status).toBe('COMPLETED');
        expect(game.babble.scores['0']).toBe(-13);
        expect(game.babble.scores['1']).toBe(19);
        expect(game.babble.winners).toEqual([1]);
        expect(game.babble.endSummary?.reason).toBe('consecutive_passes');
        expect(game.babble.endSummary?.passCount).toBe(2);
        expect(game.babble.endSummary?.timeoutCount).toBe(0);
    });

    it('records timeouts when consecutive turn clocks expire', () => {
        const game = createNewGameRecord('babble-to-end', 'Alice', {
            maxPlayers: 2,
            playMode: 'turn',
            hintsEnabled: false,
            turnSeconds: 60
        });
        game.players[1].name = 'Bob';
        activateGameFromLobby(game, 1000);
        game.babble.scores['0'] = 8;
        game.babble.scores['1'] = 3;
        game.babble.racks['0'] = [createTile('Q')]; // 10
        game.babble.racks['1'] = [createTile('J'), createTile('K')]; // 8 + 5 = 13

        expect(applyTurnTimeoutPass(game, 1000 + 60_000)?.ok).toBe(true);
        expect(game.status).toBe('ACTIVE');
        expect(game.babble.moveHistory.at(-1)?.kind).toBe('timeout');

        expect(applyTurnTimeoutPass(game, game.babble.turnEndsAt!)?.ok).toBe(true);
        expect(game.status).toBe('COMPLETED');
        expect(game.babble.scores['0']).toBe(-2);
        expect(game.babble.scores['1']).toBe(-10);
        expect(game.babble.endSummary?.reason).toBe('consecutive_passes');
        expect(game.babble.endSummary?.timeoutCount).toBe(2);
        expect(game.babble.endSummary?.passCount).toBe(0);

        const reason = describeEndReason(game, game.babble.endSummary!);
        expect(reason).toContain('timed out');
        expect(reason).toContain('negative');
    });

    it('going out via place builds end summary', () => {
        const game = createNewGameRecord('babble-place-out', 'Alice', {
            maxPlayers: 2,
            playMode: 'turn',
            hintsEnabled: false,
            turnSeconds: null
        });
        game.players[1].name = 'Bob';
        activateGameFromLobby(game, 1000);
        game.babble.bag = [];
        game.babble.scores['0'] = 10;
        game.babble.scores['1'] = 10;
        const h = createTile('H');
        const i = createTile('I');
        game.babble.racks['0'] = [h, i];
        game.babble.racks['1'] = [createTile('B')]; // 3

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
        expect(game.babble.endSummary?.wentOutSlot).toBe(0);
        expect(game.babble.scores['1']).toBe(7);
    });
});

describe('endgame summary copy', () => {
    it('formats winner headlines', () => {
        expect(formatWinnerHeadline([{ slotIndex: 0, name: 'Alice', color: '#fff' }])).toBe(
            'Alice wins!'
        );
        expect(
            formatWinnerHeadline([
                { slotIndex: 0, name: 'Alice', color: '#fff' },
                { slotIndex: 1, name: 'Bob', color: '#000' }
            ])
        ).toBe('Tie between Alice and Bob!');
    });
});
