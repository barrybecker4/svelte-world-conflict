/**
 * Pending purchase decision after landing on an unowned property.
 * Persisted in game state so reload can restore the Buy / Decline prompt.
 */
import type { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import type { LandingAction } from '#lib/game/mechanics/LandingHandler.js';
import { LandingHandler } from '#lib/game/mechanics/LandingHandler.js';

export interface PendingPurchase {
    propertyId: number;
    playerSlot: number;
}

export function setPendingPurchaseFromLanding(
    gs: GalactopolyGameState,
    playerSlot: number,
    landingAction: LandingAction | null | undefined
): void {
    if (landingAction?.type === 'buy-property' && landingAction.propertyId !== undefined) {
        gs.state.pendingPurchase = {
            propertyId: landingAction.propertyId,
            playerSlot
        };
        return;
    }
    // A non-buy landing replaces any prior pending purchase for this turn.
    if (gs.state.pendingPurchase?.playerSlot === playerSlot) {
        gs.state.pendingPurchase = undefined;
    }
}

export function clearPendingPurchase(gs: GalactopolyGameState): void {
    gs.state.pendingPurchase = undefined;
}

export function hasPendingPurchase(gs: GalactopolyGameState, playerSlot?: number): boolean {
    const pending = gs.state.pendingPurchase;
    if (!pending) return false;
    if (playerSlot !== undefined && pending.playerSlot !== playerSlot) return false;
    return true;
}

export function assertNoPendingPurchase(gs: GalactopolyGameState, playerSlot: number): void {
    if (hasPendingPurchase(gs, playerSlot)) {
        throw new Error('Cannot act while a purchase decision is pending. Buy or decline the property first.');
    }
}

/**
 * Rebuild the Buy Property landing action from persisted pendingPurchase after reload.
 */
export function landingActionFromPendingPurchase(gs: GalactopolyGameState): LandingAction | null {
    const pending = gs.state.pendingPurchase;
    if (!pending) return null;

    const position = gs.getPlayerPosition(pending.playerSlot);
    const diceRoll = gs.state.lastDiceRoll?.total;
    const action = LandingHandler.handleLanding(gs, pending.playerSlot, position, diceRoll);

    if (action.type !== 'buy-property' || action.propertyId !== pending.propertyId) {
        return null;
    }

    return action;
}
