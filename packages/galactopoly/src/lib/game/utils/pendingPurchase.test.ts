import { describe, expect, it, vi } from 'vitest';
import { applyRoll } from '#lib/game/actions/commands/roll.js';
import { applyBuyProperty, applyDeclineProperty } from '#lib/game/actions/commands/property.js';
import { applyEndTurn } from '#lib/game/actions/commands/turn.js';
import { TurnManager } from '#lib/game/mechanics/TurnManager.js';
import { LandingHandler } from '#lib/game/mechanics/LandingHandler.js';
import { createTestGameState } from '#lib/game/mechanics/__tests__/testHelpers.js';
import { PROPERTIES } from '#lib/game/constants/properties.js';
import { logicalToPhysical, physicalToLogical } from '#lib/game/constants/movementOrder.js';
import { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import {
    clearPendingPurchase,
    landingActionFromPendingPurchase,
    setPendingPurchaseFromLanding
} from './pendingPurchase.js';

function setupUnownedLandingRoll(die1 = 1, die2 = 1) {
    const property = PROPERTIES[0];
    const state = createTestGameState({ currentPlayerSlot: 0 });
    const playerSlot = 0;
    const startPosition = logicalToPhysical(physicalToLogical(property.position) - (die1 + die2));

    state.setPlayerPosition(playerSlot, startPosition);
    state.state.hasRolled = false;
    vi.spyOn(state.rng, 'nextInt').mockReturnValueOnce(die1).mockReturnValueOnce(die2);

    return { state, playerSlot, property };
}

describe('pendingPurchase persistence', () => {
    it('sets pendingPurchase when rolling onto an unowned property', () => {
        const { state, playerSlot, property } = setupUnownedLandingRoll();

        const result = applyRoll(state, playerSlot);

        expect(result.presentation.landingAction?.type).toBe('buy-property');
        expect(state.state.pendingPurchase).toEqual({
            propertyId: property.id,
            playerSlot
        });
    });

    it('clears pendingPurchase when buying the property', () => {
        const { state, playerSlot, property } = setupUnownedLandingRoll();
        applyRoll(state, playerSlot);
        expect(state.state.pendingPurchase).toBeDefined();

        applyBuyProperty(state, playerSlot, property.id);

        expect(state.state.pendingPurchase).toBeUndefined();
    });

    it('clears pendingPurchase when declining (auction starts)', () => {
        const { state, playerSlot, property } = setupUnownedLandingRoll();
        applyRoll(state, playerSlot);
        expect(state.state.pendingPurchase).toBeDefined();

        applyDeclineProperty(state, playerSlot, property.id);

        expect(state.state.pendingPurchase).toBeUndefined();
        expect(state.state.activeAuction?.propertyId).toBe(property.id);
    });

    it('blocks ending the turn while a purchase decision is pending', () => {
        const { state, playerSlot } = setupUnownedLandingRoll(2, 3);
        applyRoll(state, playerSlot);

        expect(TurnManager.canEndTurn(state, playerSlot)).toBe(false);
        expect(() => applyEndTurn(state, playerSlot)).toThrow(/Cannot end turn/);
    });

    it('blocks rolling again while a purchase decision is pending', () => {
        const { state, playerSlot } = setupUnownedLandingRoll(3, 3);
        applyRoll(state, playerSlot);
        expect(state.state.pendingPurchase).toBeDefined();

        expect(() => applyRoll(state, playerSlot)).toThrow(/purchase decision/i);
    });

    it('survives serialize/deserialize round-trip so reload can restore the prompt', () => {
        const { state, playerSlot, property } = setupUnownedLandingRoll();
        applyRoll(state, playerSlot);

        const restored = GalactopolyGameState.fromJSON(state.toJSON());

        expect(restored.state.pendingPurchase).toEqual({
            propertyId: property.id,
            playerSlot
        });

        const landingAction = landingActionFromPendingPurchase(restored);
        expect(landingAction?.type).toBe('buy-property');
        expect(landingAction?.propertyId).toBe(property.id);
        expect(landingAction?.propertyName).toBeTruthy();
        expect(landingAction?.propertyPrice).toBeGreaterThan(0);
    });

    it('setPendingPurchaseFromLanding only stores buy-property landings', () => {
        const state = createTestGameState({ currentPlayerSlot: 0 });
        const buy = LandingHandler.handleLanding(state, 0, PROPERTIES[0].position);
        expect(buy.type).toBe('buy-property');

        setPendingPurchaseFromLanding(state, 0, buy);
        expect(state.state.pendingPurchase?.propertyId).toBe(PROPERTIES[0].id);

        clearPendingPurchase(state);
        expect(state.state.pendingPurchase).toBeUndefined();

        setPendingPurchaseFromLanding(state, 0, { type: 'none' });
        expect(state.state.pendingPurchase).toBeUndefined();
    });
});
