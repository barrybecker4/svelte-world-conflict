/**
 * Restore Buy Property prompt from persisted pendingPurchase after reload / rejoin.
 */
import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import type { LandingAction } from '#lib/game/mechanics/LandingHandler.js';
import { landingActionFromPendingPurchase } from '#lib/game/utils/pendingPurchase.js';

export interface RestorePendingPurchaseResult {
    /** True when local player still owes a Buy / Decline decision. */
    shouldShowBuyModal: boolean;
    landingAction: LandingAction | null;
}

/**
 * If game state has a pending purchase for the local player, return the landing
 * action needed to re-open the Buy Property modal after reload.
 */
export function restorePendingPurchaseForPlayer(
    gameState: GalactopolyGameStateData | null | undefined,
    playerSlotIndex: number
): RestorePendingPurchaseResult {
    const pending = gameState?.pendingPurchase;
    if (!pending || pending.playerSlot !== playerSlotIndex || !gameState) {
        return { shouldShowBuyModal: false, landingAction: null };
    }

    const gs = GalactopolyGameState.fromJSON(gameState);
    const landingAction = landingActionFromPendingPurchase(gs);
    if (!landingAction) {
        return { shouldShowBuyModal: false, landingAction: null };
    }

    return { shouldShowBuyModal: true, landingAction };
}
