/**
 * Composable for calculating property action permissions
 */
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { RentCalculator } from '$lib/game/mechanics/RentCalculator';
import { type AnyProperty } from '$lib/game/mechanics/propertyUtils';
import type { Property } from '$lib/game/entities/gameTypes';
import type { PropertyTypeInfo } from './types';
import { logger } from 'multiplayer-framework/shared';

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

function getNoActionPermissions(ownership: {
    buildingCount: { colonies: number; cities: number };
    isMortgaged: boolean;
}): PropertyPermissions {
    const { colonies, cities } = ownership.buildingCount;
    return {
        canBuildColony: false,
        canBuildCity: false,
        canSellBuilding: colonies > 0 || cities > 0,
        canSellProperty: colonies === 0 && cities === 0 && !ownership.isMortgaged,
        canMortgage: false,
        canUnmortgage: false
    };
}

function getSpaceportUtilityPermissions(
    state: GalactopolyGameState,
    playerSlotIndex: number,
    ownership: { isMortgaged: boolean },
    costs: PropertyCosts
): PropertyPermissions {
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

function canSellOrMortgageProperty(
    state: GalactopolyGameState,
    playerSlotIndex: number,
    property: AnyProperty,
    ownership: {
        buildingCount: { colonies: number; cities: number };
        isMortgaged: boolean;
    }
): boolean {
    const { colonies, cities } = ownership.buildingCount;
    const hasNoBuildingsOnThisProperty = colonies === 0 && cities === 0;
    
    if (!hasNoBuildingsOnThisProperty || ownership.isMortgaged) {
        return false;
    }
    
    const hasSolarSystemImprovements = hasImprovementsInSolarSystemSet(state, playerSlotIndex, property);
    return !hasSolarSystemImprovements;
}

function getRegularPropertyPermissions(
    state: GalactopolyGameState,
    playerSlotIndex: number,
    property: AnyProperty,
    propertyType: PropertyTypeInfo,
    ownership: {
        buildingCount: { colonies: number; cities: number };
        isMortgaged: boolean;
    },
    costs: PropertyCosts
): PropertyPermissions {
    const p = property as unknown as { color?: string };
    const { colonies, cities } = ownership.buildingCount;
    const playerCredits = state.getPlayerCredits(playerSlotIndex);
    
    if (!p.color) {
        logger.warn('Regular property missing color in permissions check', { propertyId: property.id });
        return getNoActionPermissions(ownership);
    }
    
    const hasMonopoly = RentCalculator.hasColorMonopoly(state, p.color, playerSlotIndex);

    const canBuildColony = cities === 0 && colonies < 4 && hasMonopoly && playerCredits >= costs.colonyCost;
    const canBuildCity = cities === 0 && colonies >= 4 && playerCredits >= costs.cityCost;
    const canSellBuilding = colonies > 0 || cities > 0;
    const canSellProperty = canSellOrMortgageProperty(state, playerSlotIndex, property, ownership);
    const canMortgage = canSellOrMortgageProperty(state, playerSlotIndex, property, ownership);
    const canUnmortgage = ownership.isMortgaged && playerCredits >= costs.unmortgageCost;

    return {
        canBuildColony,
        canBuildCity,
        canSellBuilding,
        canSellProperty,
        canMortgage,
        canUnmortgage
    };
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
    if (!canTakeActions || !property || !gameState) {
        return getNoActionPermissions(ownership);
    }

    const state = GalactopolyGameState.fromJSON(gameState);

    if (propertyType.isSpaceport || propertyType.isUtility) {
        return getSpaceportUtilityPermissions(state, playerSlotIndex, ownership, costs);
    }

    if (!propertyType.isRegularProperty) {
        return getNoActionPermissions(ownership);
    }

    return getRegularPropertyPermissions(state, playerSlotIndex, property, propertyType, ownership, costs);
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
