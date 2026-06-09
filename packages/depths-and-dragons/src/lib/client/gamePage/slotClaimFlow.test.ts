import { describe, expect, it, vi } from 'vitest';
import { claimPlayerSlot, resolveStartedGameRejoin } from './slotClaimFlow';
import { createNewGameRecord } from '@dnd/game-core/lifecycle/initialState';
import { PLAYER_COLORS } from '@dnd/game-core/player/limits';

describe('resolveStartedGameRejoin', () => {
    it('returns pickPlayer when saved slot is unavailable', () => {
        const game = createNewGameRecord('dnd-1', 'Host', 2, PLAYER_COLORS);
        game.status = 'ACTIVE';
        game.players[1] = { slotIndex: 1, name: 'Taken', color: '#0f0' };
        const result = resolveStartedGameRejoin(game, null, null, 'claim-new');
        expect(result.type).toBe('pickPlayer');
        if (result.type === 'pickPlayer') {
            expect(result.availableSlots).toContain(0);
            expect(result.claimId).toBe('claim-new');
        }
    });
});

describe('claimPlayerSlot', () => {
    it('claims slot and returns player name from source game', async () => {
        const source = createNewGameRecord('dnd-1', 'Host', 2, PLAYER_COLORS);
        source.status = 'ACTIVE';
        const claimedGame = { ...source, lastUpdateAt: 500 };
        const claimApi = vi.fn().mockResolvedValue({
            claimId: 'claim-abc',
            game: claimedGame
        });
        const result = await claimPlayerSlot('dnd-1', 0, 'claim-abc', source, {
            claimPlayerSlot: claimApi
        });
        expect(result.claimId).toBe('claim-abc');
        expect(result.game).toBe(claimedGame);
        expect(result.playerName).toBe('Host');
    });
});
