/**
 * Validation helpers for game mechanics
 * Common validation functions to reduce duplication
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { getPropertyById } from '../constants/properties';

/**
 * Validate that a player owns a property
 * Returns error message if validation fails, null if valid
 */
export function validateOwnership(
    state: GalactopolyGameState,
    playerSlot: number,
    propertyId: number
): string | null {
    const owner = state.getPropertyOwner(propertyId);
    if (owner !== playerSlot) {
        return 'You do not own this property';
    }
    return null;
}

/**
 * Validate that a property is not mortgaged
 * Returns error message if validation fails, null if valid
 */
export function validateNotMortgaged(
    state: GalactopolyGameState,
    propertyId: number
): string | null {
    if (state.isPropertyMortgaged(propertyId)) {
        return 'Cannot perform this action on mortgaged property';
    }
    return null;
}

/**
 * Validate that a player is in jail
 * Returns error message if validation fails, null if valid
 */
export function validatePlayerInJail(
    state: GalactopolyGameState,
    playerSlot: number
): string | null {
    if (!state.isPlayerInJail(playerSlot)) {
        return 'Player is not in jail';
    }
    return null;
}

/**
 * Validate basic building requirements (ownership, not mortgaged, valid property)
 * Returns error message if validation fails, null if valid
 */
export function validateBasicBuildingRequirements(
    state: GalactopolyGameState,
    playerSlot: number,
    propertyId: number
): string | null {
    const ownershipError = validateOwnership(state, playerSlot, propertyId);
    if (ownershipError) {
        return ownershipError;
    }

    const mortgagedError = validateNotMortgaged(state, propertyId);
    if (mortgagedError) {
        return 'Cannot build on mortgaged property';
    }

    const property = getPropertyById(propertyId);
    if (!property) {
        return 'Invalid property';
    }

    return null;
}

