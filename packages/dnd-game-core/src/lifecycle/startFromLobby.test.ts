import { describe, it, expect } from 'vitest';
import { createNewGameRecord } from './initialState';
import { PLAYER_COLORS } from '../player/limits';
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
        game.playerSetups = {
            '0': { characterName: 'A', race: 'Human', charClass: 'Fighter', gender: 'Male' },
            '1': { characterName: 'B', race: 'Elf', charClass: 'Rogue', gender: 'Female' }
        };
        expect(isLobbyReadyToStart(game)).toBe(true);
        expect(tryStartFromLobby(game, Date.now())).toBe(true);
        expect(game.status).toBe('ACTIVE');
        expect(game.dnd.sheets['1']?.race).toBe('Elf');
        expect(game.playerSetups).toBeUndefined();
    });

    it('leaves lobby chat empty until activation', () => {
        const game = createNewGameRecord('g3', 'Host', 3, PLAYER_COLORS, 'sunless-citadel');
        expect(game.dnd.chatTail).toHaveLength(0);
    });
});
