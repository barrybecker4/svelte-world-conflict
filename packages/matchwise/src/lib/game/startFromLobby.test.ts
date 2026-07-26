import { describe, expect, it } from 'vitest';
import { createNewGameRecord } from './initialState';
import { PLAYER_COLORS } from './constants';
import { activateGameFromLobby, canHostStart, isLobbyReadyToStart } from './startFromLobby';

describe('startFromLobby', () => {
    it('is ready at create when maxPlayers is 1', () => {
        const game = createNewGameRecord('matchwise-solo', 'Host', 1, PLAYER_COLORS);
        expect(isLobbyReadyToStart(game)).toBe(true);
    });

    it('is ready when every seat is filled', () => {
        const game = createNewGameRecord('matchwise-lobby', 'Host', 2, PLAYER_COLORS);
        expect(isLobbyReadyToStart(game)).toBe(false);
        game.players[1] = { ...game.players[1]!, name: 'Guest' };
        expect(isLobbyReadyToStart(game)).toBe(true);
    });

    it('allows host start with at least one player', () => {
        const game = createNewGameRecord('matchwise-lobby', 'Host', 2, PLAYER_COLORS);
        expect(canHostStart(game)).toBe(true);
    });

    it('activates game from lobby', () => {
        const game = createNewGameRecord('matchwise-lobby', 'Host', 1, PLAYER_COLORS);
        activateGameFromLobby(game, Date.now());
        expect(game.status).toBe('ACTIVE');
        expect(game.matchwise.visibleCardIds.length).toBeGreaterThan(0);
    });
});
