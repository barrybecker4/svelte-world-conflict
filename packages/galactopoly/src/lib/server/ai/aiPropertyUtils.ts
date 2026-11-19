/**
 * AI Property Utilities
 * Shared utilities for property calculations used across AI decision-making
 */
import type { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { PropertyManager } from '#lib/game/mechanics/PropertyManager.js';
import { getPropertyByAnyType } from '#lib/game/mechanics/propertyUtils.js';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '#lib/game/constants/boardLayout.js';

/**
 * Get the adjusted property price (base price * multiplier)
 */
export function getAdjustedPropertyPrice(state: GalactopolyGameState, propertyId: number): number {
    const propertyPrice = PropertyManager.getPropertyPrice(propertyId);
    return Math.floor(propertyPrice * state.state.settings.planetsCostMultiple);
}

/**
 * Get the value of a completed set for a specific property
 * Returns the completedSetValue for the property's set
 */
export function getCompletedSetValueForProperty(propertyId: number): number {
    const property = getPropertyByAnyType(propertyId);
    if (!property) return 0;
    return property.completedSetValue || 0;
}

/**
 * Get two-of-three bonus for a property
 */
export function getTwoOfThreeBonusForProperty(propertyId: number): number {
    const property = getPropertyByAnyType(propertyId);
    if (!property) return 0;
    return property.twoOfThreeBonus || 0;
}

/**
 * Get set key for a property (for tracking completed sets)
 */
export function getSetKeyForProperty(propertyId: number): string | null {
    const property = getPropertyByAnyType(propertyId);
    if (!property) return null;

    if (property.type === 'property') {
        return `planet-${property.color}`;
    } else if (property.type === 'spaceport') {
        return 'spaceport';
    } else if (property.type === 'utility') {
        return 'utility';
    }

    return null;
}

/**
 * Check if a player would complete a set after gaining/losing properties
 */
export function wouldCompleteSet(
    state: GalactopolyGameState,
    playerSlot: number,
    propertiesGaining: number[],
    propertiesLosing: number[]
): boolean {
    const currentProps = new Set(state.getPlayerProperties(playerSlot));

    // Remove properties being lost
    for (const propId of propertiesLosing) {
        currentProps.delete(propId);
    }

    // Add properties being gained
    for (const propId of propertiesGaining) {
        currentProps.add(propId);
    }

    // Check each property being gained to see if it completes a set
    for (const propId of propertiesGaining) {
        const property = getPropertyByAnyType(propId);
        if (!property) continue;

        if (property.type === 'property') {
            const color = property.color;
            const allPropsOfColor = state.state.properties.filter(p => p.color === color);
            const wouldHaveAll = allPropsOfColor.every(p => currentProps.has(p.id));

            if (wouldHaveAll) {
                const allUnmortgaged = allPropsOfColor.every(prop => {
                    if (propertiesGaining.includes(prop.id)) return true;
                    return !state.isPropertyMortgaged(prop.id);
                });
                if (allUnmortgaged) {
                    return true;
                }
            }
        } else if (property.type === 'spaceport') {
            const wouldHaveAllSpaceports = SPACEPORT_PROPERTIES.every(sp => currentProps.has(sp.id));
            if (wouldHaveAllSpaceports) {
                const allUnmortgaged = SPACEPORT_PROPERTIES.every(sp => {
                    if (propertiesGaining.includes(sp.id)) return true;
                    return !state.isPropertyMortgaged(sp.id);
                });
                if (allUnmortgaged) {
                    return true;
                }
            }
        } else if (property.type === 'utility') {
            const wouldHaveAllUtilities = UTILITY_PROPERTIES.every(u => currentProps.has(u.id));
            if (wouldHaveAllUtilities) {
                const allUnmortgaged = UTILITY_PROPERTIES.every(u => {
                    if (propertiesGaining.includes(u.id)) return true;
                    return !state.isPropertyMortgaged(u.id);
                });
                if (allUnmortgaged) {
                    return true;
                }
            }
        }
    }

    return false;
}

/**
 * Check if a player would have 2-of-3 (or 2-of-4 for spaceports) in a set after gaining/losing properties,
 * where the remaining properties in that set are unowned. Used to prefer trades that progress toward a set.
 */
export function wouldHaveTwoOfThree(
    state: GalactopolyGameState,
    playerSlot: number,
    propertiesGaining: number[],
    propertiesLosing: number[]
): boolean {
    const currentProps = new Set(state.getPlayerProperties(playerSlot));
    for (const propId of propertiesLosing) currentProps.delete(propId);
    for (const propId of propertiesGaining) currentProps.add(propId);

    const processedSets = new Set<string>();

    for (const propId of propertiesGaining) {
        const property = getPropertyByAnyType(propId);
        if (!property) continue;

        if (property.type === 'property') {
            const color = property.color;
            const setKey = `planet-${color}`;
            if (processedSets.has(setKey)) continue;
            processedSets.add(setKey);

            const allPropsOfColor = state.state.properties.filter(p => p.color === color);
            const ownedCount = allPropsOfColor.filter(p => currentProps.has(p.id)).length;
            const unownedCount = allPropsOfColor.filter(p => state.getPropertyOwner(p.id) === undefined).length;
            if (
                ownedCount >= 2 &&
                unownedCount > 0 &&
                !wouldCompleteSet(state, playerSlot, propertiesGaining, propertiesLosing)
            ) {
                return true;
            }
        } else if (property.type === 'spaceport') {
            const setKey = 'spaceport';
            if (processedSets.has(setKey)) continue;
            processedSets.add(setKey);

            const ownedCount = SPACEPORT_PROPERTIES.filter(sp => currentProps.has(sp.id)).length;
            const unownedCount = SPACEPORT_PROPERTIES.filter(sp => state.getPropertyOwner(sp.id) === undefined).length;
            if (
                ownedCount >= 2 &&
                unownedCount > 0 &&
                !wouldCompleteSet(state, playerSlot, propertiesGaining, propertiesLosing)
            ) {
                return true;
            }
        }
    }
    return false;
}

/**
 * Get the total completed set value for properties being gained
 * This sums up the set values for any sets that would be completed
 */
export function getCompletedSetValue(
    state: GalactopolyGameState,
    playerSlot: number,
    propertiesGaining: number[],
    propertiesLosing: number[]
): number {
    const currentProps = new Set(state.getPlayerProperties(playerSlot));

    // Remove properties being lost
    for (const propId of propertiesLosing) {
        currentProps.delete(propId);
    }

    // Add properties being gained
    for (const propId of propertiesGaining) {
        currentProps.add(propId);
    }

    const completedSets = new Set<string>();

    for (const propId of propertiesGaining) {
        const property = getPropertyByAnyType(propId);
        if (!property) continue;

        if (property.type === 'property') {
            const color = property.color;
            const allPropsOfColor = state.state.properties.filter(p => p.color === color);
            const wouldHaveAll = allPropsOfColor.every(p => currentProps.has(p.id));

            if (wouldHaveAll) {
                const allUnmortgaged = allPropsOfColor.every(prop => {
                    if (propertiesGaining.includes(prop.id)) return true;
                    return !state.isPropertyMortgaged(prop.id);
                });
                if (allUnmortgaged) {
                    completedSets.add(`planet-${color}`);
                }
            }
        } else if (property.type === 'spaceport') {
            const wouldHaveAllSpaceports = SPACEPORT_PROPERTIES.every(sp => currentProps.has(sp.id));
            if (wouldHaveAllSpaceports) {
                const allUnmortgaged = SPACEPORT_PROPERTIES.every(sp => {
                    if (propertiesGaining.includes(sp.id)) return true;
                    return !state.isPropertyMortgaged(sp.id);
                });
                if (allUnmortgaged) {
                    completedSets.add('spaceport');
                }
            }
        } else if (property.type === 'utility') {
            const wouldHaveAllUtilities = UTILITY_PROPERTIES.every(u => currentProps.has(u.id));
            if (wouldHaveAllUtilities) {
                const allUnmortgaged = UTILITY_PROPERTIES.every(u => {
                    if (propertiesGaining.includes(u.id)) return true;
                    return !state.isPropertyMortgaged(u.id);
                });
                if (allUnmortgaged) {
                    completedSets.add('utility');
                }
            }
        }
    }

    // Sum up the set values for completed sets
    let totalValue = 0;
    for (const propId of propertiesGaining) {
        const setKey = getSetKeyForProperty(propId);
        if (setKey && completedSets.has(setKey)) {
            totalValue += getCompletedSetValueForProperty(propId);
            // Only count each set once
            completedSets.delete(setKey);
        }
    }

    return totalValue;
}
