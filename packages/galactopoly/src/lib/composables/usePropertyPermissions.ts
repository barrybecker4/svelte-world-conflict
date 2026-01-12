/**
 * Composable for calculating property action permissions
 */
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { RentCalculator } from '$lib/game/mechanics/RentCalculator';
import { getPropertyByAnyType, type AnyProperty } from '$lib/game/mechanics/propertyUtils';
import type { Property } from '$lib/game/entities/gameTypes';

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
    
    // Check if property can be sold - must have no buildings on this property
    // AND no buildings on any property in the solar system set (if part of a completed set)
    const hasNoBuildingsOnThisProperty = colonies === 0 && cities === 0;
    const canSellPropertyBasedOnBuildings = hasNoBuildingsOnThisProperty && !ownership.isMortgaged;
    
    let canSellProperty = canSellPropertyBasedOnBuildings;
    if (canSellPropertyBasedOnBuildings) {
        const hasSolarSystemImprovements = hasImprovementsInSolarSystemSet(state, playerSlotIndex, property);
        canSellProperty = !hasSolarSystemImprovements;
    }
    
    // Check if property can be mortgaged - must have no buildings on this property
    // AND no buildings on any property in the solar system set (if part of a completed set)
    const canMortgageBasedOnBuildings = !ownership.isMortgaged && hasNoBuildingsOnThisProperty;
    
    // Additional check: if part of a completed solar system set, all properties in set must have no buildings
    let canMortgage = canMortgageBasedOnBuildings;
    if (canMortgageBasedOnBuildings) {
        const hasSolarSystemImprovements = hasImprovementsInSolarSystemSet(state, playerSlotIndex, property);
        canMortgage = !hasSolarSystemImprovements;
    }
    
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

/**
 * Check if there are any improvements on any property in a completed solar system set
 * Returns true if improvements exist, false otherwise
 */
function hasImprovementsInSolarSystemSet(
    state: GalactopolyGameState,
    playerSlot: number,
    property: AnyProperty
): boolean {
    if (!property || property.type !== 'property') {
        return false; // Not a regular property, so not part of a solar system
    }

    const planetProperty = property as Property;
    const color = planetProperty.color;

    // Check if player has monopoly (owns all properties of this color)
    const hasMonopoly = RentCalculator.hasColorMonopoly(state, color, playerSlot);
    if (!hasMonopoly) {
        return false; // Not a completed set
    }

    // Get all properties of this color
    const allPropsOfColor = state.state.properties.filter(p => p.color === color);
    
    // Check if all properties in the set are unmortgaged
    const allUnmortgaged = allPropsOfColor.every(prop => !state.isPropertyMortgaged(prop.id));
    if (!allUnmortgaged) {
        return false; // Set is not complete (some properties are mortgaged)
    }

    // Check if there are any improvements (colonies or cities) on any property in the solar system
    for (const prop of allPropsOfColor) {
        const { colonies, cities } = state.getBuildingCount(prop.id);
        if (colonies > 0 || cities > 0) {
            return true; // Found improvements
        }
    }

    return false; // No improvements found
}
