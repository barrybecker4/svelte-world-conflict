/**
 * Property lookup utilities
 * Unified functions for finding properties of any type (regular, spaceport, utility)
 */
import { getPropertyById } from '../constants/properties';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '../constants/boardLayout';
import type { Property, SpacePort, Utility, GalactopolyGameStateData } from '../entities/gameTypes';
import { GalactopolyGameState } from '../state/GalactopolyGameState';
import { RentCalculator } from './RentCalculator';

export type AnyProperty = Property | SpacePort | Utility;

/**
 * Get a property of any type by ID
 * Returns the property if found, undefined otherwise
 */
export function getPropertyByAnyType(propertyId: number): AnyProperty | undefined {
    // Check regular properties first
    const property = getPropertyById(propertyId);
    if (property) {
        return property;
    }

    // Check spaceports
    const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.id === propertyId);
    if (spaceport) {
        return spaceport;
    }

    // Check utilities
    const utility = UTILITY_PROPERTIES.find(u => u.id === propertyId);
    if (utility) {
        return utility;
    }

    return undefined;
}

/**
 * Get the price of a property by ID
 * Returns 0 if property not found
 */
export function getPropertyPrice(propertyId: number): number {
    const property = getPropertyByAnyType(propertyId);
    return property?.price ?? 0;
}

/**
 * Get the mortgage value of a property by ID
 * Returns 0 if property not found
 */
export function getMortgageValue(propertyId: number): number {
    const property = getPropertyByAnyType(propertyId);
    return property?.mortgageValue ?? 0;
}

/**
 * Check if a property is part of a completed set (all properties in set owned by same player and unmortgaged)
 * Returns true if the property is in a completed set, false otherwise
 */
export function isPropertyInCompletedSet(
    gameState: GalactopolyGameStateData,
    propertyId: number
): boolean {
    const property = getPropertyByAnyType(propertyId);
    if (!property) {
        return false;
    }

    // Convert to GalactopolyGameState for easier access to methods
    const state = GalactopolyGameState.fromJSON(gameState);
    
    // Handle mortgaged properties - they can't be in a completed set
    if (state.isPropertyMortgaged(propertyId)) {
        return false;
    }

    // Get property owner
    const owner = state.getPropertyOwner(propertyId);
    if (owner === undefined) {
        return false;
    }

    // Check planets (solar systems)
    if (property.type === 'property') {
        const planetProperty = property as Property;
        const color = planetProperty.color;
        
        // Check if player has monopoly
        const hasMonopoly = RentCalculator.hasColorMonopoly(state, color, owner);
        if (!hasMonopoly) {
            return false;
        }

        // Get all properties of this color
        const allPropsOfColor = gameState.properties.filter(p => p.color === color);
        
        // Verify all properties in the set are unmortgaged
        const allUnmortgaged = allPropsOfColor.every(prop => !state.isPropertyMortgaged(prop.id));
        return allUnmortgaged;
    }

    // Check spaceports
    if (property.type === 'spaceport') {
        // Check if player owns all 4 spaceports
        const allSpaceportsOwned = SPACEPORT_PROPERTIES.every(sp => {
            const spOwner = state.getPropertyOwner(sp.id);
            return spOwner === owner;
        });

        if (!allSpaceportsOwned) {
            return false;
        }

        // Verify all spaceports are unmortgaged
        const spaceportIds = SPACEPORT_PROPERTIES.map(sp => sp.id);
        const allUnmortgaged = spaceportIds.every(propId => !state.isPropertyMortgaged(propId));
        return allUnmortgaged;
    }

    // Check utilities
    if (property.type === 'utility') {
        // Check if player owns both utilities
        const allUtilitiesOwned = UTILITY_PROPERTIES.every(u => {
            const uOwner = state.getPropertyOwner(u.id);
            return uOwner === owner;
        });

        if (!allUtilitiesOwned) {
            return false;
        }

        // Verify both utilities are unmortgaged
        const utilityIds = UTILITY_PROPERTIES.map(u => u.id);
        const allUnmortgaged = utilityIds.every(propId => !state.isPropertyMortgaged(propId));
        return allUnmortgaged;
    }

    return false;
}

/**
 * Get tradable properties for a player (unmortgaged, no buildings)
 * Returns array of property IDs that can be traded
 */
export function getTradableProperties(
    gameState: GalactopolyGameStateData,
    playerSlotIndex: number
): number[] {
    const state = GalactopolyGameState.fromJSON(gameState);
    const owned = state.getPlayerProperties(playerSlotIndex);
    
    return owned.filter(propId => {
        // Exclude mortgaged
        if (state.isPropertyMortgaged(propId)) return false;
        // Exclude properties with buildings
        const { colonies, cities } = state.getBuildingCount(propId);
        if (colonies > 0 || cities > 0) return false;
        return true;
    });
}

/**
 * Get property type information
 * Returns object with isSpaceport, isUtility, isRegularProperty, and propertyColor
 */
export function getPropertyTypeInfo(propertyId: number | undefined): {
    isSpaceport: boolean;
    isUtility: boolean;
    isRegularProperty: boolean;
    propertyColor: string;
} {
    if (!propertyId) {
        return {
            isSpaceport: false,
            isUtility: false,
            isRegularProperty: false,
            propertyColor: 'light-blue'
        };
    }

    const property = getPropertyByAnyType(propertyId);
    const isSpaceport = SPACEPORT_PROPERTIES.some(sp => sp.id === propertyId);
    const isUtility = UTILITY_PROPERTIES.some(u => u.id === propertyId);
    const isRegularProperty = !!property && !isSpaceport && !isUtility;
    const propertyColor = isSpaceport ? 'spaceport' : isUtility ? 'utility' : ((property as any)?.color || 'light-blue');

    return {
        isSpaceport,
        isUtility,
        isRegularProperty,
        propertyColor
    };
}

