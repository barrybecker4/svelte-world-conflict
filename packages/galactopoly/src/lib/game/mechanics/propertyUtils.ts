/**
 * Property lookup utilities
 * Unified functions for finding properties of any type (regular, spaceport, utility)
 */
import { getPropertyById } from '../constants/properties';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '../constants/boardLayout';
import type { Property, SpacePort, Utility, GalactopolyGameStateData } from '../entities/gameTypes';
import { GalactopolyGameState } from '../state/GalactopolyGameState';
import { PropertySetManager } from './PropertySetManager';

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
 * Get the name of a property by ID
 * Returns 'property' if property not found
 */
export function getPropertyName(propertyId: number): string {
    const property = getPropertyByAnyType(propertyId);
    return property?.name ?? 'property';
}

/**
 * Check if a property is part of a completed set (all properties in set owned by same player and unmortgaged)
 * Returns true if the property is in a completed set, false otherwise
 */
export function isPropertyInCompletedSet(
    gameState: GalactopolyGameStateData,
    propertyId: number
): boolean {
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

    // Use PropertySetManager to check set completion
    const result = PropertySetManager.checkSetCompletion(state, owner, propertyId);
    return result.completed;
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

/** Hex colors for property/solar system/spaceport/utility for use in log messages */
const PROPERTY_COLOR_HEX: Record<string, string> = {
    'brown': '#8b4513',
    'light-blue': '#87ceeb',
    'purple': '#9370db',
    'orange': '#ff8c00',
    'red': '#dc143c',
    'yellow': '#ffd700',
    'green': '#228b22',
    'blue': '#4169e1',
    'spaceport': '#90ee90',
    'utility': '#b7abfa'
};

/**
 * Get hex color for a property (solar system, spaceport, or utility) for use in log message styling
 */
export function getPropertyColorHex(propertyId: number | undefined): string {
    if (!propertyId) return '#e2e8f0';
    const { propertyColor } = getPropertyTypeInfo(propertyId);
    return PROPERTY_COLOR_HEX[propertyColor] ?? '#e2e8f0';
}

