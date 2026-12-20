import { describe, expect, it } from 'vitest';
import { PLAYER_COLORS } from './constants';
import { createNewGameRecord } from './lobby/initialState';
import type { GameRecord } from './types';
import { createRematchRecord, isSeatedPlayer, markRematchArrival } from './rematch';

function completedSource(overrides: Partial<GameRecord> = {}): GameRecord {
    const source = createNewGameRecord('old', 'Host', {
        maxPlayers: 2,
        playMode: 'turn',
        hintsEnabled: true,
        turnSeconds: 60
    });
    source.status = 'COMPLETED';
    source.players[1] = { slotIndex: 1, name: 'Guest', color: PLAYER_COLORS[1]! };
    source.babble.winners = [0];
    return { ...source, ...overrides };
}

describe('createRematchRecord', () => {
    it('auto-starts a single-human rematch and copies options', () => {
        const source = completedSource({
            players: [
                { slotIndex: 0, name: 'Host', color: PLAYER_COLORS[0]! },
                { slotIndex: 1, name: '', color: PLAYER_COLORS[1]! }
            ]
        });
        const rematch = createRematchRecord(source, 'new-solo', 2000);
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.babble.playMode).toBe('turn');
        expect(rematch.babble.hintsEnabled).toBe(true);
        expect(rematch.babble.turnSeconds).toBe(60);
        expect(rematch.babble.winners).toBeNull();
        expect(Object.keys(rematch.babble.racks)).toEqual(['0']);
        expect(rematch.maxPlayers).toBe(2);
    });

    it('keeps two-human rematches pending until arrivals', () => {
        const rematch = createRematchRecord(completedSource(), 'new-duo', 2000);
        expect(rematch.status).toBe('PENDING');
        expect(rematch.rematchArrivedSlots).toEqual([]);
        expect(rematch.players.map(p => p.name)).toEqual(['Host', 'Guest']);
        expect(rematch.babble.board.flat().every(cell => cell.letter === null)).toBe(true);
        expect(rematch.hostSlotIndex).toBe(0);
    });
});

describe('markRematchArrival', () => {
    it('starts when every named human has arrived', () => {
        const rematch = createRematchRecord(completedSource(), 'new-duo', 1000);
        expect(markRematchArrival(rematch, 0, 1001).started).toBe(false);
        expect(rematch.status).toBe('PENDING');

        const second = markRematchArrival(rematch, 1, 1002);
        expect(second.started).toBe(true);
        expect(rematch.status).toBe('ACTIVE');
        expect(rematch.babble.winners).toBeNull();
        expect(rematch.babble.racks['0']?.length).toBeGreaterThan(0);
        expect(rematch.babble.racks['1']?.length).toBeGreaterThan(0);
    });

    it('is idempotent for a slot that already arrived', () => {
        const rematch = createRematchRecord(completedSource(), 'new-duo', 1000);
        markRematchArrival(rematch, 0, 1001);
        const again = markRematchArrival(rematch, 0, 1002);
        expect(again.alreadyArrived).toBe(true);
        expect(rematch.rematchArrivedSlots).toEqual([0]);
    });
});

describe('isSeatedPlayer', () => {
    it('requires a named seat', () => {
        const game = completedSource({
            status: 'PENDING',
            players: [
                { slotIndex: 0, name: 'Host', color: PLAYER_COLORS[0]! },
                { slotIndex: 1, name: '', color: PLAYER_COLORS[1]! }
            ]
        });
        expect(isSeatedPlayer(game, 0)).toBe(true);
        expect(isSeatedPlayer(game, 1)).toBe(false);
    });
});
