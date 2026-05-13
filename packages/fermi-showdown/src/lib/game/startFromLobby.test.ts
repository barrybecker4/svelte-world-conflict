import { describe, expect, it } from 'vitest';
import { createNewGameRecord } from './initialState';
import { PLAYER_COLORS } from './constants';
import { isLobbyReadyToStart } from './startFromLobby';

describe('isLobbyReadyToStart', () => {
    it('is true when every seat has a player (solo)', () => {
        const g = createNewGameRecord('g1', 'Host', 1, PLAYER_COLORS, 'medium', 3);
        expect(isLobbyReadyToStart(g)).toBe(true);
    });

    it('is false when an open seat remains', () => {
        const g = createNewGameRecord('g1', 'Host', 3, PLAYER_COLORS, 'medium', 3);
        expect(isLobbyReadyToStart(g)).toBe(false);
    });

    it('is true when all seats in a multi-player game are filled', () => {
        const g = createNewGameRecord('g1', 'Host', 2, PLAYER_COLORS, 'medium', 3);
        g.players[1] = { slotIndex: 1, name: 'Guest', color: g.players[1]!.color, isAI: false };
        expect(isLobbyReadyToStart(g)).toBe(true);
    });
});
