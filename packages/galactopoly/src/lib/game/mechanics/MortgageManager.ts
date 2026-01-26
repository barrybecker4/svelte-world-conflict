/**
 * Mortgage Manager
 * Handles mortgaged properties Set conversion and operations
 */
import type { GalactopolyGameStateData } from '../entities/gameTypes';

/**
 * Ensure mortgagedProperties is a Set, converting from array if needed
 */
export function ensureMortgagedPropertiesSet(state: GalactopolyGameStateData): Set<number> {
    if (!(state.mortgagedProperties instanceof Set)) {
        state.mortgagedProperties = Array.isArray(state.mortgagedProperties)
            ? new Set(state.mortgagedProperties)
            : new Set();
    }
    return state.mortgagedProperties;
}

/**
 * Check if a property is mortgaged
 */
export function isPropertyMortgaged(state: GalactopolyGameStateData, propertyId: number): boolean {
    const mortgagedSet = ensureMortgagedPropertiesSet(state);
    return mortgagedSet.has(propertyId);
}

/**
 * Mortgage a property
 */
export function mortgageProperty(state: GalactopolyGameStateData, propertyId: number): void {
    const mortgagedSet = ensureMortgagedPropertiesSet(state);
    mortgagedSet.add(propertyId);
}

/**
 * Unmortgage a property
 */
export function unmortgageProperty(state: GalactopolyGameStateData, propertyId: number): void {
    const mortgagedSet = ensureMortgagedPropertiesSet(state);
    mortgagedSet.delete(propertyId);
}
