/**
 * Property Validation
 * Validation helpers for property operations
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { getPropertyByAnyType } from './propertyUtils';
import { RentCalculator } from './RentCalculator';
import { getSetNameForColor } from '../constants/colorNames';
import type { Property } from '../entities/gameTypes';

export class PropertyValidation {
    /**
     * Check if a property is part of a completed solar system set and if there are any improvements
     * on any planets in that solar system. Returns an error message if improvements exist, null otherwise.
     */
    static checkSolarSystemImprovements(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number
    ): string | null {
        const property = getPropertyByAnyType(propertyId);
        if (!property || property.type !== 'property') {
            return null; // Not a regular property, so not part of a solar system
        }

        const planetProperty = property as Property;
        const color = planetProperty.color;

        // Check if player has monopoly (owns all properties of this color)
        const hasMonopoly = RentCalculator.hasColorMonopoly(state, color, playerSlot);
        if (!hasMonopoly) {
            return null; // Not a completed set
        }

        // Get all properties of this color
        const allPropsOfColor = state.state.properties.filter(p => p.color === color);
        
        // Check if all properties in the set are unmortgaged
        const allUnmortgaged = allPropsOfColor.every(prop => !state.isPropertyMortgaged(prop.id));
        if (!allUnmortgaged) {
            return null; // Set is not complete (some properties are mortgaged)
        }

        // Check if there are any improvements (colonies or cities) on any property in the solar system
        for (const prop of allPropsOfColor) {
            const { colonies, cities } = state.getBuildingCount(prop.id);
            if (colonies > 0 || cities > 0) {
                const setName = getSetNameForColor(color);
                return `Cannot mortgage or sell property in ${setName} until all improvements on planets in that solar system are sold first`;
            }
        }

        return null; // No improvements found, action is allowed
    }
}
