import { describe, expect, it } from 'vitest';
import { isLobbyReadyToStart, tryStartFromLobby } from '../../lifecycle/startFromLobby';
import { lobbyGame } from '../helpers/gameFixtures';

describe('lobby to active integration', () => {
    it('starts sunless-citadel game with sheets and blueprint map when all seats filled', () => {
        const game = lobbyGame(2);
        game.players[1] = { ...game.players[1]!, name: 'Guest' };
        game.playerSetups = {
            '0': { characterName: 'Host', race: 'Human', charClass: 'Fighter', gender: 'Male' },
            '1': { characterName: 'Guest', race: 'Elf', charClass: 'Rogue', gender: 'Female' }
        };

        expect(isLobbyReadyToStart(game)).toBe(true);
        expect(tryStartFromLobby(game, Date.now())).toBe(true);
        expect(game.status).toBe('ACTIVE');
        expect(game.dnd.sheets['0']?.class).toBe('Fighter');
        expect(game.dnd.sheets['1']?.race).toBe('Elf');
        expect(game.playerSetups).toBeUndefined();
        expect(game.dnd.explorationMap).toBeDefined();
        expect(game.dnd.campaignLevels).toBeDefined();
    });
});
