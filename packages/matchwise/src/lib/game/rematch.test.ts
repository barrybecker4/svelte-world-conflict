import { describe, expect, it } from 'vitest';
import { createNewGameRecord } from './initialState';
import { beginMatchwiseGame } from './logic';
import { PLAYER_COLORS } from './constants';
import { createRematchRecord, isSeatedPlayer, markRematchArrival } from './rematch';

describe('createRematchRecord', () => {
    it('auto-starts solo rematches', () => {
        const source = createNewGameRecord('old', 'Host', 1, PLAYER_COLORS, {
            endCondition: 'firstToN',
            firstToN: 3,
            hintLevel: 'pulse'
        });
        beginMatchwiseGame(source);
        source.status = 'COMPLETED';
        const rematch = createRematchRecord(source, 'new-solo', Date.now());
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.matchwise.settings.endCondition).toBe('firstToN');
        expect(rematch.matchwise.settings.firstToN).toBe(3);
        expect(rematch.matchwise.targetMatches).toBe(3);
        expect(rematch.players[0]?.name).toBe('Host');
        expect(rematch.hostSlotIndex).toBe(0);
    });

    it('keeps multiplayer rematches pending until arrivals', () => {
        const source = createNewGameRecord('old', 'Host', 2, PLAYER_COLORS, {
            endCondition: 'timed',
            timedSeconds: 180,
            hintLevel: 'off'
        });
        source.players[1] = { ...source.players[1]!, name: 'Guest' };
        beginMatchwiseGame(source);
        source.status = 'COMPLETED';
        const rematch = createRematchRecord(source, 'new-duo', Date.now());
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([]);
        expect(rematch.maxPlayers).toBe(2);
        expect(rematch.players.map(p => p.name)).toEqual(['Host', 'Guest']);
        expect(rematch.matchwise.settings.endCondition).toBe('timed');
        expect(rematch.matchwise.endsAt).toBeNull();
    });

    it('preserves empty seats when host started early', () => {
        const source = createNewGameRecord('old', 'Host', 3, PLAYER_COLORS);
        source.players[1] = { ...source.players[1]!, name: 'Guest' };
        beginMatchwiseGame(source);
        source.status = 'COMPLETED';
        const rematch = createRematchRecord(source, 'new-three', Date.now());
        expect(rematch.maxPlayers).toBe(3);
        expect(rematch.players[2]?.name).toBe('');
        expect(rematch.status).toBe('PENDING');
    });
});

describe('markRematchArrival', () => {
    it('starts when every named seat has arrived', () => {
        const source = createNewGameRecord('old', 'Host', 2, PLAYER_COLORS);
        source.players[1] = { ...source.players[1]!, name: 'Guest' };
        beginMatchwiseGame(source);
        source.status = 'COMPLETED';
        const rematch = createRematchRecord(source, 'new-duo', 1000);
        expect(rematch.status).toBe('PENDING');

        const first = markRematchArrival(rematch, 0, 1001);
        expect(first.started).toBe(false);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([0]);

        const second = markRematchArrival(rematch, 1, 1002);
        expect(second.started).toBe(true);
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.matchwise.visibleCardIds.length).toBeGreaterThan(0);
    });

    it('ignores empty seats when deciding all-arrived', () => {
        const source = createNewGameRecord('old', 'Host', 3, PLAYER_COLORS);
        source.players[1] = { ...source.players[1]!, name: 'Guest' };
        beginMatchwiseGame(source);
        source.status = 'COMPLETED';
        const rematch = createRematchRecord(source, 'new-three', 1000);

        markRematchArrival(rematch, 0, 1001);
        const second = markRematchArrival(rematch, 1, 1002);
        expect(second.started).toBe(true);
        expect(rematch.status).toBe('ACTIVE');
    });

    it('is idempotent for a slot that already arrived', () => {
        const source = createNewGameRecord('old', 'Host', 2, PLAYER_COLORS);
        source.players[1] = { ...source.players[1]!, name: 'Guest' };
        beginMatchwiseGame(source);
        source.status = 'COMPLETED';
        const rematch = createRematchRecord(source, 'new-duo', 1000);
        markRematchArrival(rematch, 0, 1001);
        const again = markRematchArrival(rematch, 0, 1002);
        expect(again.started).toBe(false);
        expect(again.alreadyArrived).toBe(true);
        expect(rematch.rematchArrivedSlots).toEqual([0]);
    });
});

describe('isSeatedPlayer', () => {
    it('requires a named seat', () => {
        const game = createNewGameRecord('g', 'Host', 2, PLAYER_COLORS);
        expect(isSeatedPlayer(game, 0)).toBe(true);
        expect(isSeatedPlayer(game, 1)).toBe(false);
    });
});
