/**
 * Rent calculation for Galactopoly
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import type { Property } from '../entities/gameTypes';
import { getPropertyById } from '../constants/properties';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '../constants/boardLayout';

export class RentCalculator {
    /**
     * Calculate rent for a property
     */
    static calculateRent(
        state: GalactopolyGameState,
        propertyId: number,
        ownerSlot: number,
        diceRoll?: number
    ): number {
        // Check if it's a spaceport or utility first
        const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.id === propertyId);
        if (spaceport) {
            return this.calculateSpaceportRent(state, propertyId, ownerSlot);
        }
        
        const utility = UTILITY_PROPERTIES.find(u => u.id === propertyId);
        if (utility) {
            return this.calculateUtilityRent(state, propertyId, ownerSlot, diceRoll || 7);
        }
        
        const property = getPropertyById(propertyId);
        if (!property) {
            return 0;
        }

        // Check if mortgaged
        if (state.isPropertyMortgaged(propertyId)) {
            return 0;
        }

        // Get building count
        const { colonies, cities } = state.getBuildingCount(propertyId);

        // If has city, return city rent
        if (cities > 0) {
            return property.rentWithCity;
        }

        // If has colonies, return colony rent
        if (colonies > 0) {
            return property.rentWithColony[colonies - 1] || property.baseRent;
        }

        // Check if owner has all properties of same color
        const hasMonopoly = this.hasColorMonopoly(state, property.color, ownerSlot);
        if (hasMonopoly) {
            return property.baseRent * 2; // Double rent if monopoly
        }

        return property.baseRent;
    }

    /**
     * Check if player owns all properties of a color
     */
    static hasColorMonopoly(
        state: GalactopolyGameState,
        color: string,
        ownerSlot: number
    ): boolean {
        const playerProps = state.getPlayerProperties(ownerSlot);
        const allPropsOfColor = state.state.properties.filter(p => p.color === color);
        
        return allPropsOfColor.every(prop => playerProps.includes(prop.id));
    }

    /**
     * Calculate spaceport rent
     */
    static calculateSpaceportRent(
        state: GalactopolyGameState,
        propertyId: number,
        ownerSlot: number
    ): number {
        const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.id === propertyId);
        if (!spaceport) return 0;

        if (state.isPropertyMortgaged(propertyId)) {
            return 0;
        }

        // Count owned spaceports
        const ownedSpaceports = SPACEPORT_PROPERTIES.filter(sp => {
            const owner = state.getPropertyOwner(sp.id);
            return owner === ownerSlot && !state.isPropertyMortgaged(sp.id);
        }).length;

        return spaceport.rent[ownedSpaceports - 1] || spaceport.rent[0];
    }

    /**
     * Calculate utility rent
     */
    static calculateUtilityRent(
        state: GalactopolyGameState,
        propertyId: number,
        ownerSlot: number,
        diceRoll: number
    ): number {
        const utility = UTILITY_PROPERTIES.find(u => u.id === propertyId);
        if (!utility) return 0;

        if (state.isPropertyMortgaged(propertyId)) {
            return 0;
        }

        // Count owned utilities
        const ownedUtilities = UTILITY_PROPERTIES.filter(u => {
            const owner = state.getPropertyOwner(u.id);
            return owner === ownerSlot && !state.isPropertyMortgaged(u.id);
        }).length;

        // Rent is 4x dice roll for 1 utility, 10x for 2 utilities
        const multiplier = ownedUtilities === 2 ? 10 : 4;
        return diceRoll * multiplier;
    }
}

