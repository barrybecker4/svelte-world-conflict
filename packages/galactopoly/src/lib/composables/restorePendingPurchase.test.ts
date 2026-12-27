import { describe, expect, it } from 'vitest';
import { createTestGameState } from '#lib/game/mechanics/__tests__/testHelpers.js';
import { PROPERTIES } from '#lib/game/constants/properties.js';
import { restorePendingPurchaseForPlayer } from './restorePendingPurchase.js';

describe('restorePendingPurchaseForPlayer', () => {
    it('returns buy-property landing action when pendingPurchase matches local player', () => {
        const property = PROPERTIES[0];
        const state = createTestGameState({ currentPlayerSlot: 0 });
        state.setPlayerPosition(0, property.position);
        state.state.pendingPurchase = { propertyId: property.id, playerSlot: 0 };
        state.state.lastDiceRoll = { die1: 2, die2: 3, total: 5, isDoubles: false };

        const result = restorePendingPurchaseForPlayer(state.toJSON(), 0);

        expect(result.shouldShowBuyModal).toBe(true);
        expect(result.landingAction?.type).toBe('buy-property');
        expect(result.landingAction?.propertyId).toBe(property.id);
        expect(result.landingAction?.propertyPrice).toBeGreaterThan(0);
    });

    it('does not restore for a different local player slot', () => {
        const property = PROPERTIES[0];
        const state = createTestGameState({ currentPlayerSlot: 0 });
        state.setPlayerPosition(0, property.position);
        state.state.pendingPurchase = { propertyId: property.id, playerSlot: 0 };

        const result = restorePendingPurchaseForPlayer(state.toJSON(), 1);

        expect(result.shouldShowBuyModal).toBe(false);
        expect(result.landingAction).toBeNull();
    });

    it('returns nothing when there is no pendingPurchase', () => {
        const state = createTestGameState({ currentPlayerSlot: 0 });

        const result = restorePendingPurchaseForPlayer(state.toJSON(), 0);

        expect(result.shouldShowBuyModal).toBe(false);
        expect(result.landingAction).toBeNull();
    });
});
