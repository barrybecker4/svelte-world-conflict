/**
 * Composable for derived game state: canAffordProperty, canAffordRent, activeAuction.
 * Component uses the returned getters inside $derived() for reactivity.
 */
import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
import type { LandingAction } from '#lib/game/mechanics/LandingHandler.js';
import type { AuctionState } from '#lib/game/entities/gameTypes.js';
import { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';

export interface UseGameDerivedStateInput {
    getGameState: () => GalactopolyGameStateData | null;
    getPendingLandingAction: () => LandingAction | null;
    getPlayerSlotIndex: () => number;
}

export interface UseGameDerivedStateReturn {
    getCanAffordProperty: () => boolean;
    getCanAffordRent: () => boolean;
    getActiveAuction: () => AuctionState | null;
}

/**
 * Returns getters for derived values. Use in component: canAffordProperty = $derived(derived.getCanAffordProperty())
 */
export function useGameDerivedState(input: UseGameDerivedStateInput): UseGameDerivedStateReturn {
    const { getGameState, getPendingLandingAction, getPlayerSlotIndex } = input;

    function getCanAffordProperty(): boolean {
        const action = getPendingLandingAction();
        const state = getGameState();
        const slotIndex = getPlayerSlotIndex();
        if (action?.propertyPrice === undefined) return true;
        return (state?.playerCredits[slotIndex] ?? 0) >= action.propertyPrice;
    }

    function getCanAffordRent(): boolean {
        const action = getPendingLandingAction();
        const state = getGameState();
        const slotIndex = getPlayerSlotIndex();
        if (action?.rent === undefined) return true;
        return (state?.playerCredits[slotIndex] ?? 0) >= action.rent;
    }

    function getActiveAuction(): AuctionState | null {
        const state = getGameState();
        if (!state) return null;
        const obj = GalactopolyGameState.fromJSON(state);
        return obj.state.activeAuction ?? null;
    }

    return { getCanAffordProperty, getCanAffordRent, getActiveAuction };
}
