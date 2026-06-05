import { describe, expect, it } from 'vitest';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';
import { applyJoinGameRequest, validateJoinGameRequest } from './joinGameRequest';

describe('validateJoinGameRequest', () => {
    it('auto-picks first empty seat', () => {
        const game = createNewGameRecord('dnd-join', 'Host', 2, PLAYER_COLORS);
        const result = validateJoinGameRequest(game, {
            playerName: 'Lobby',
            playerSetup: {
                characterName: 'Guest',
                race: 'Human',
                charClass: 'Fighter',
                gender: 'Male'
            }
        });
        expect(result.ok).toBe(true);
        if (result.ok) {
            expect(result.slot).toBe(1);
            expect(result.claimId).toBeTruthy();
        }
    });

    it('rejects started games', () => {
        const game = createNewGameRecord('dnd-join', 'Host', 2, PLAYER_COLORS);
        game.status = 'ACTIVE';
        const result = validateJoinGameRequest(game, {
            playerName: 'Lobby',
            playerSetup: {
                characterName: 'Guest',
                race: 'Human',
                charClass: 'Fighter',
                gender: 'Male'
            }
        });
        expect(result.ok).toBe(false);
    });
});

describe('applyJoinGameRequest', () => {
    it('assigns player and claim to slot', () => {
        const game = createNewGameRecord('dnd-join', 'Host', 2, PLAYER_COLORS);
        const { started, slot, claimId } = applyJoinGameRequest(
            game,
            1,
            'claim-guest',
            {
                characterName: 'Guest',
                race: 'Human',
                charClass: 'Fighter',
                gender: 'Male'
            }
        );
        expect(started).toBe(true);
        expect(slot).toBe(1);
        expect(claimId).toBe('claim-guest');
        expect(game.players[1]!.name).toBe('Guest');
        expect(game.slotClaims?.['1']).toBe('claim-guest');
    });
});
