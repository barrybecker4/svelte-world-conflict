/**
 * Composable for calculating property action permissions
 */
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { RentCalculator } from '$lib/game/mechanics/RentCalculator';
import type { AnyProperty } from '$lib/game/mechanics/propertyUtils';

export interface PropertyTypeInfo {
    isSpaceport: boolean;
    isUtility: boolean;
    isRegularProperty: boolean;
}

export interface PropertyCosts {
    mortgageValue: number;
    unmortgageCost: number;
    colonyCost: number;
    cityCost: number;
}

export interface PropertyPermissions {
    canBuildColony: boolean;
    canBuildCity: boolean;
    canSellBuilding: boolean;
    canSellProperty: boolean;
    canMortgage: boolean;
    canUnmortgage: boolean;
}

export function usePropertyPermissions(
    canTakeActions: boolean,
    property: AnyProperty | null,
    propertyType: PropertyTypeInfo,
    gameState: GalactopolyGameStateData | null,
    playerSlotIndex: number,
    ownership: {
        buildingCount: { colonies: number; cities: number };
        isMortgaged: boolean;
    },
    costs: PropertyCosts
): PropertyPermissions {
    // Handle case where we can't take actions or property doesn't exist
    if (!canTakeActions || !property) {
        return {
            canBuildColony: false,
            canBuildCity: false,
            canSellBuilding: ownership.buildingCount.colonies > 0 || ownership.buildingCount.cities > 0,
            canSellProperty: ownership.buildingCount.colonies === 0 && ownership.buildingCount.cities === 0 && !ownership.isMortgaged,
            canMortgage: false,
            canUnmortgage: false
        };
    }

    const state = GalactopolyGameState.fromJSON(gameState!);
    const { colonies, cities } = ownership.buildingCount;

    // Handle spaceports and utilities (they don't have buildings, but can be mortgaged)
    if (propertyType.isSpaceport || propertyType.isUtility) {
        const canMortgage = !ownership.isMortgaged;
        const canUnmortgage = ownership.isMortgaged &&
            state.getPlayerCredits(playerSlotIndex) >= costs.unmortgageCost;
        
        return {
            canBuildColony: false,
            canBuildCity: false,
            canSellBuilding: false,
            canSellProperty: !ownership.isMortgaged,
            canMortgage,
            canUnmortgage
        };
    }

    // Handle regular properties (planets)
    if (!propertyType.isRegularProperty) {
        return {
            canBuildColony: false,
            canBuildCity: false,
            canSellBuilding: ownership.buildingCount.colonies > 0 || ownership.buildingCount.cities > 0,
            canSellProperty: ownership.buildingCount.colonies === 0 && ownership.buildingCount.cities === 0 && !ownership.isMortgaged,
            canMortgage: false,
            canUnmortgage: false
        };
    }

    const p = property as unknown as { color: string };

    const canBuildColony = cities === 0 && colonies < 4 &&
        RentCalculator.hasColorMonopoly(state, p.color, playerSlotIndex) &&
        state.getPlayerCredits(playerSlotIndex) >= costs.colonyCost;
    const canBuildCity = cities === 0 && colonies >= 4 &&
        state.getPlayerCredits(playerSlotIndex) >= costs.cityCost;
    const canSellBuilding = colonies > 0 || cities > 0;
    const canSellProperty = colonies === 0 && cities === 0 && !ownership.isMortgaged;
    const canMortgage = !ownership.isMortgaged && colonies === 0 && cities === 0;
    const canUnmortgage = ownership.isMortgaged &&
        state.getPlayerCredits(playerSlotIndex) >= costs.unmortgageCost;

    return {
        canBuildColony,
        canBuildCity,
        canSellBuilding,
        canSellProperty,
        canMortgage,
        canUnmortgage
    };
}
