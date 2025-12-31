/**
 * Property lookup utilities
 * Unified functions for finding properties of any type (regular, spaceport, utility)
 */
import { getPropertyById } from '../constants/properties';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '../constants/boardLayout';
import type { Property, SpacePort, Utility } from '../entities/gameTypes';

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

