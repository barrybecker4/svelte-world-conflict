import { describe, expect, it } from 'vitest';
import { createNewGameRecord } from './initialState';
import { PLAYER_COLORS } from './constants';
import { activateGameFromLobby } from './startFromLobby';
import { createRematchRecord, isSeatedPlayer, markRematchArrival } from './rematch';

describe('createRematchRecord', () => {
    it('auto-starts solo rematches and copies settings', () => {
        const source = createNewGameRecord('old', 'Host', 1, PLAYER_COLORS, 'hard', 5);
        activateGameFromLobby(source, 1);
        source.status = 'COMPLETED';
        const rematch = createRematchRecord(source, 'new-solo', Date.now());
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.fermi.difficulty).toBe('hard');
        expect(rematch.fermi.totalRounds).toBe(5);
        expect(rematch.players[0]?.name).toBe('Host');
        expect(rematch.fermi.roundIndex).toBe(0);
    });

    it('keeps multiplayer rematches pending until arrivals', () => {
        const source = createNewGameRecord('old', 'Host', 2, PLAYER_COLORS, 'easy', 3);
        source.players[1] = { ...source.players[1]!, name: 'Guest' };
        activateGameFromLobby(source, 1);
        source.status = 'COMPLETED';
        const rematch = createRematchRecord(source, 'new-duo', Date.now());
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([]);
        expect(rematch.players.map(p => p.name)).toEqual(['Host', 'Guest']);
        expect(rematch.fermi.difficulty).toBe('easy');
    });
});

describe('markRematchArrival', () => {
    it('starts when every named human has arrived', () => {
        const source = createNewGameRecord('old', 'Host', 2, PLAYER_COLORS, 'medium', 3);
        source.players[1] = { ...source.players[1]!, name: 'Guest' };
        source.status = 'COMPLETED';
        const rematch = createRematchRecord(source, 'new-duo', 1000);
        expect(markRematchArrival(rematch, 0, 1001).started).toBe(false);
        const second = markRematchArrival(rematch, 1, 1002);
        expect(second.started).toBe(true);
        expect(rematch.status).toBe('ACTIVE');
    });

    it('is idempotent for a slot that already arrived', () => {
        const source = createNewGameRecord('old', 'Host', 2, PLAYER_COLORS, 'medium', 3);
        source.players[1] = { ...source.players[1]!, name: 'Guest' };
        source.status = 'COMPLETED';
        const rematch = createRematchRecord(source, 'new-duo', 1000);
        markRematchArrival(rematch, 0, 1001);
        const again = markRematchArrival(rematch, 0, 1002);
        expect(again.alreadyArrived).toBe(true);
        expect(again.started).toBe(false);
    });
});

describe('isSeatedPlayer', () => {
    it('requires a named seat', () => {
        const game = createNewGameRecord('g', 'Host', 2, PLAYER_COLORS, 'medium', 3);
        expect(isSeatedPlayer(game, 0)).toBe(true);
        expect(isSeatedPlayer(game, 1)).toBe(false);
    });
});
