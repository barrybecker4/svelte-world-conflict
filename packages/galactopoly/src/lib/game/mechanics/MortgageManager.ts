/**
 * Mortgage Manager
 * Handles mortgaged properties Set conversion and operations
 */
import type { GalactopolyGameStateData } from '../entities/gameTypes';

/** Read mortgaged property ids without mutating game state. */
export function toMortgagedPropertyIds(
    mortgagedProperties: GalactopolyGameStateData['mortgagedProperties'] | number[] | undefined | null
): number[] {
    if (mortgagedProperties instanceof Set) {
        return Array.from(mortgagedProperties);
    }
    if (Array.isArray(mortgagedProperties)) {
        return mortgagedProperties;
    }
    return [];
}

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
 * Check if a property is mortgaged (read-only; does not mutate state)
 */
export function isPropertyMortgaged(state: GalactopolyGameStateData, propertyId: number): boolean {
    return toMortgagedPropertyIds(state.mortgagedProperties).includes(propertyId);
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
