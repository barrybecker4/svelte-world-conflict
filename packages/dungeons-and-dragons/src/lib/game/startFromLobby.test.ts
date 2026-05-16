import { describe, it, expect } from 'vitest';
import { createNewGameRecord } from './initialState';
import { PLAYER_COLORS } from './constants';
import { isLobbyReadyToStart, tryStartFromLobby } from './startFromLobby';

describe('startFromLobby', () => {
    it('does not auto-start a multi-seat table with only the host', () => {
        const game = createNewGameRecord('g1', 'Host', 4, PLAYER_COLORS, 'sunless-citadel');
        expect(isLobbyReadyToStart(game)).toBe(false);
        expect(tryStartFromLobby(game, Date.now())).toBe(false);
        expect(game.status).toBe('PENDING');
    });

    it('auto-starts when every seat is filled', () => {
        const game = createNewGameRecord('g2', 'A', 2, PLAYER_COLORS, 'sunless-citadel');
        game.players[1] = { ...game.players[1]!, name: 'B' };
        expect(isLobbyReadyToStart(game)).toBe(true);
        expect(tryStartFromLobby(game, Date.now())).toBe(true);
        expect(game.status).toBe('ACTIVE');
    });

    it('leaves lobby chat empty until activation', () => {
        const game = createNewGameRecord('g3', 'Host', 3, PLAYER_COLORS, 'sunless-citadel');
        expect(game.dnd.chatTail).toHaveLength(0);
    });
});
