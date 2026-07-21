import { describe, expect, it } from 'vitest';
import { createNewGameRecord } from './initialState';
import { activateGameFromLobby, canHostStart, countNamedPlayers, isLobbyReadyToStart } from './startFromLobby';
import { PLAYER_COLORS } from './constants';

const settings = {
    playMode: 'competitive' as const,
    difficulty: 'easy' as const,
    gridSize: 9 as const,
    allowValidation: true,
    showValidationReasons: false,
    allowPencilMarks: true,
            allowCellNotes: false
};

describe('startFromLobby', () => {
    it('counts named players', () => {
        const game = createNewGameRecord('g1', 'Alice', 2, PLAYER_COLORS, settings);
        expect(countNamedPlayers(game)).toBe(1);
        game.players[1]!.name = 'Bob';
        expect(countNamedPlayers(game)).toBe(2);
    });

    it('requires all slots filled before lobby is ready', () => {
        const game = createNewGameRecord('g1', 'Alice', 2, PLAYER_COLORS, settings);
        expect(isLobbyReadyToStart(game)).toBe(false);
        game.players[1]!.name = 'Bob';
        expect(isLobbyReadyToStart(game)).toBe(true);
    });

    it('allows host start with at least one named player', () => {
        const game = createNewGameRecord('g1', 'Alice', 2, PLAYER_COLORS, settings);
        expect(canHostStart(game)).toBe(true);
    });

    it('activates game and deals puzzle', () => {
        const game = createNewGameRecord('g1', 'Alice', 1, PLAYER_COLORS, settings);
        activateGameFromLobby(game, 99);
        expect(game.status).toBe('ACTIVE');
        expect(game.sudoku.givens.length).toBe(9);
        expect(game.sudoku.solution).toBeDefined();
    });
});
