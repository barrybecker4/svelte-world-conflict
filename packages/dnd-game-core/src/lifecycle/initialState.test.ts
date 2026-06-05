import { describe, it, expect } from 'vitest';
import { createNewGameRecord, emptyPlayer } from './initialState';
import { PLAYER_COLORS } from '../player/limits';

describe('emptyPlayer', () => {
    it('returns an empty seated player with the given slot and color', () => {
        const p = emptyPlayer(2, '#abc');
        expect(p).toEqual({
            slotIndex: 2,
            name: '',
            color: '#abc',
            isAI: false
        });
    });
});

describe('createNewGameRecord', () => {
    it('creates a PENDING lobby with host on slot 0 and empty other slots', () => {
        const game = createNewGameRecord('dnd-abc', 'Alice', 4, PLAYER_COLORS);
        expect(game.gameId).toBe('dnd-abc');
        expect(game.status).toBe('PENDING');
        expect(game.maxPlayers).toBe(4);
        expect(game.hostSlotIndex).toBe(0);
        expect(game.players[0]!.name).toBe('Alice');
        expect(game.players[1]!.name).toBe('');
        expect(game.players[2]!.name).toBe('');
        expect(game.players[3]!.name).toBe('');
        expect(game.dnd.scenarioId).toBeTruthy();
        expect(game.createdAt).toBeGreaterThan(0);
        expect(game.lastUpdateAt).toBe(game.createdAt);
    });
});
