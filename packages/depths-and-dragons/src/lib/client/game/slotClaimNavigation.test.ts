import { describe, expect, it, vi, beforeEach } from 'vitest';

const { saveGameCreator } = vi.hoisted(() => ({
    saveGameCreator: vi.fn()
}));

vi.mock('multiplayer-framework/shared', () => ({
    createClientStorage: vi.fn(() => ({
        saveGameCreator
    }))
}));

import { getClientErrorMessage, persistSlotClaim } from './slotClaimNavigation';

vi.mock('$app/navigation', () => ({
    goto: vi.fn(async () => undefined)
}));

describe('slotClaimNavigation', () => {
    beforeEach(() => {
        saveGameCreator.mockReset();
    });

    it('getClientErrorMessage reads Error message', () => {
        expect(getClientErrorMessage(new Error('boom'), 'fallback')).toBe('boom');
        expect(getClientErrorMessage(42, 'fallback')).toBe('fallback');
    });

    it('persistSlotClaim saves creator metadata', () => {
        persistSlotClaim(
            'dnd-abc',
            { playerSlotIndex: 1, claimId: 'claim-1' },
            {
                characterName: 'Guest',
                race: 'Human',
                charClass: 'Fighter',
                gender: 'Male'
            }
        );
        expect(saveGameCreator).toHaveBeenCalledWith('dnd-abc', {
            playerId: '1',
            playerSlotIndex: 1,
            playerName: 'Guest',
            claimId: 'claim-1'
        });
    });
});
