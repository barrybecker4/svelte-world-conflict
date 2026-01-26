/**
 * Rent calculation for Galactopoly
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '../constants/boardLayout';
import { getPropertyByAnyType } from './propertyUtils';
import type { Property, SpacePort, Utility } from '../entities/gameTypes';

export class RentCalculator {
    /**
     * Count owned properties of a specific type that are not mortgaged
     */
    private static countOwnedPropertiesOfType(
        state: GalactopolyGameState,
        ownerSlot: number,
        propertyList: Array<SpacePort | Utility>
    ): number {
        return propertyList.filter(prop => {
            const owner = state.getPropertyOwner(prop.id);
            return owner === ownerSlot && !state.isPropertyMortgaged(prop.id);
        }).length;
    }

    /**
     * Calculate rent for a property
     */
    static calculateRent(
        state: GalactopolyGameState,
        propertyId: number,
        ownerSlot: number,
        diceRoll?: number
    ): number {
        const property = getPropertyByAnyType(propertyId);
        if (!property) {
            throw new Error(`Invalid propertyId: ${propertyId}`);
        }

        // Check if mortgaged
        if (state.isPropertyMortgaged(propertyId)) {
            return 0;
        }

        // Handle spaceports
        if (property.type === 'spaceport') {
            return this.calculateSpaceportRent(state, propertyId, ownerSlot);
        }
        
        // Handle utilities
        if (property.type === 'utility') {
            return this.calculateUtilityRent(state, propertyId, ownerSlot, diceRoll || 7);
        }
        
        // Handle regular properties
        const regularProperty = property as Property;

        // Get building count
        const { colonies, cities } = state.getBuildingCount(propertyId);

        // If has city, return city rent
        if (cities > 0) {
            return regularProperty.rentWithCity;
        }

        // If has colonies, return colony rent
        if (colonies > 0) {
            return regularProperty.rentWithColony[colonies - 1] || regularProperty.baseRent;
        }

        // Check if owner has all properties of same color
        const hasMonopoly = this.hasColorMonopoly(state, regularProperty.color, ownerSlot);
        if (hasMonopoly) {
            return regularProperty.baseRent * 2; // Double rent if monopoly
        }

        return regularProperty.baseRent;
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
        if (!spaceport) {
            throw new Error(`Invalid spaceport propertyId: ${propertyId}`);
        }

        const ownedCount = this.countOwnedPropertiesOfType(state, ownerSlot, SPACEPORT_PROPERTIES);
        return spaceport.rent[ownedCount - 1] || spaceport.rent[0];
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
        if (!utility) {
            throw new Error(`Invalid utility propertyId: ${propertyId}`);
        }

        const ownedCount = this.countOwnedPropertiesOfType(state, ownerSlot, UTILITY_PROPERTIES);
        // Rent is 4x dice roll for 1 utility, 10x for 2 utilities
        const multiplier = ownedCount === 2 ? 10 : 4;
        return diceRoll * multiplier;
    }
}

