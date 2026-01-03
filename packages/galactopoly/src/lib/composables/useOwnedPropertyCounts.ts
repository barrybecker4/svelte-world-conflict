/**
 * Composable for counting owned properties
 */
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '$lib/game/constants/boardLayout';

export interface PropertyTypeInfo {
    isSpaceport: boolean;
    isUtility: boolean;
}

export interface OwnedPropertyCounts {
    ownedSpaceportCount: number;
    ownedUtilityCount: number;
}

export function useOwnedPropertyCounts(
    gameState: GalactopolyGameStateData | null,
    ownershipOwnerSlot: number | null,
    propertyType: PropertyTypeInfo
): OwnedPropertyCounts {
    return $derived.by(() => {
        if (!gameState || ownershipOwnerSlot === null) {
            return { ownedSpaceportCount: 0, ownedUtilityCount: 0 };
        }
        const state = GalactopolyGameState.fromJSON(gameState);
        const ownerSlot = ownershipOwnerSlot;

        const ownedSpaceportCount = propertyType.isSpaceport
            ? SPACEPORT_PROPERTIES.filter(prop => {
                const owner = state.getPropertyOwner(prop.id);
                return owner === ownerSlot && !state.isPropertyMortgaged(prop.id);
            }).length
            : 0;

        const ownedUtilityCount = propertyType.isUtility
            ? UTILITY_PROPERTIES.filter(prop => {
                const owner = state.getPropertyOwner(prop.id);
                return owner === ownerSlot && !state.isPropertyMortgaged(prop.id);
            }).length
            : 0;

        return { ownedSpaceportCount, ownedUtilityCount };
    });
}
