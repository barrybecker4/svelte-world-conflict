/**
 * Property buying, selling, and mortgaging mechanics
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { GALACTOPOLY_CONSTANTS } from '../constants/gameConstants';
import { getPropertyPrice as getPropertyPriceUtil, getMortgageValue as getMortgageValueUtil, getPropertyByAnyType } from './propertyUtils';
import { validateOwnership } from './validationHelpers';
import { getPropertyById } from '../constants/properties';
import { RentCalculator } from './RentCalculator';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '../constants/boardLayout';
import type { Property } from '../entities/gameTypes';

export class PropertyManager {
    /**
     * Buy a property
     */
    static buyProperty(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number
    ): { success: boolean; error?: string } {
        // Check if property is already owned
        const owner = state.getPropertyOwner(propertyId);
        if (owner !== undefined) {
            return { success: false, error: 'Property is already owned' };
        }

        // Get property price
        const price = this.getPropertyPrice(state, propertyId);
        if (price === 0) {
            return { success: false, error: 'Invalid property' };
        }

        // Apply cost multiple from settings
        const adjustedPrice = Math.floor(price * state.state.settings.planetsCostMultiple);

        // Check if player can afford
        if (!state.canAfford(playerSlot, adjustedPrice)) {
            return { success: false, error: 'Insufficient credits' };
        }

        // Transfer credits and property
        state.subtractCredits(playerSlot, adjustedPrice);
        state.addProperty(playerSlot, propertyId);

        return { success: true };
    }

    /**
     * Buy a property at a specific price (used for auctions)
     */
    static buyPropertyAtPrice(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number,
        price: number
    ): { success: boolean; error?: string } {
        // Check if property is already owned
        const owner = state.getPropertyOwner(propertyId);
        if (owner !== undefined) {
            return { success: false, error: 'Property is already owned' };
        }

        // Validate price
        if (price <= 0) {
            return { success: false, error: 'Invalid price' };
        }

        // Check if player can afford
        if (!state.canAfford(playerSlot, price)) {
            return { success: false, error: 'Insufficient credits' };
        }

        // Transfer credits and property
        state.subtractCredits(playerSlot, price);
        state.addProperty(playerSlot, propertyId);

        return { success: true };
    }

    /**
     * Get property price (with cost multiple applied)
     */
    static getPropertyPrice(state: GalactopolyGameState, propertyId: number): number {
        return getPropertyPriceUtil(propertyId);
    }

    /**
     * Mortgage a property
     */
    static mortgageProperty(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number
    ): { success: boolean; error?: string; amount?: number } {
        // Check ownership
        const ownershipError = validateOwnership(state, playerSlot, propertyId);
        if (ownershipError) {
            return { success: false, error: ownershipError };
        }

        // Check if already mortgaged
        if (state.isPropertyMortgaged(propertyId)) {
            return { success: false, error: 'Property is already mortgaged' };
        }

        // Check if has buildings
        const { colonies, cities } = state.getBuildingCount(propertyId);
        if (colonies > 0 || cities > 0) {
            return { success: false, error: 'Cannot mortgage property with buildings' };
        }

        // Check if property is part of a completed solar system set with improvements
        const solarSystemError = this.checkSolarSystemImprovements(state, playerSlot, propertyId);
        if (solarSystemError) {
            return { success: false, error: solarSystemError };
        }

        // Get mortgage value
        const amount = getMortgageValueUtil(propertyId);
        if (amount === 0) {
            return { success: false, error: 'Invalid property' };
        }

        // Mortgage property and give credits
        state.mortgageProperty(propertyId);
        state.addCredits(playerSlot, amount);

        return { success: true, amount };
    }

    /**
     * Unmortgage a property
     */
    static unmortgageProperty(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number
    ): { success: boolean; error?: string; cost?: number } {
        // Check ownership
        const ownershipError = validateOwnership(state, playerSlot, propertyId);
        if (ownershipError) {
            return { success: false, error: ownershipError };
        }

        // Check if mortgaged
        if (!state.isPropertyMortgaged(propertyId)) {
            return { success: false, error: 'Property is not mortgaged' };
        }

        // Calculate unmortgage cost (mortgage value + 10% interest)
        const mortgageValue = getMortgageValueUtil(propertyId);
        const cost = Math.floor(mortgageValue * (1 + GALACTOPOLY_CONSTANTS.MORTGAGE_INTEREST));

        // Check if player can afford
        if (!state.canAfford(playerSlot, cost)) {
            return { success: false, error: 'Insufficient credits to unmortgage' };
        }

        // Unmortgage property and charge credits
        state.unmortgageProperty(propertyId);
        state.subtractCredits(playerSlot, cost);

        return { success: true, cost };
    }

    /**
     * Get mortgage value for a property
     */
    static getMortgageValue(propertyId: number): number {
        return getMortgageValueUtil(propertyId);
    }

    /**
     * Check if a property is part of a completed solar system set and if there are any improvements
     * on any planets in that solar system. Returns an error message if improvements exist, null otherwise.
     */
    private static checkSolarSystemImprovements(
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
                // Generate set name for error message
                const colorNames: Record<string, string> = {
                    'brown': 'Brown Solar System',
                    'light-blue': 'Light Blue Solar System',
                    'purple': 'Purple Solar System',
                    'orange': 'Orange Solar System',
                    'red': 'Red Solar System',
                    'yellow': 'Yellow Solar System',
                    'green': 'Green Solar System',
                    'blue': 'Blue Solar System'
                };
                const setName = colorNames[color] || `${color} Solar System`;
                return `Cannot mortgage or sell property in ${setName} until all improvements on planets in that solar system are sold first`;
            }
        }

        return null; // No improvements found, action is allowed
    }

    /**
     * Sell buildings (colonies/cities) for half price
     */
    static sellBuildings(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number,
        count: number
    ): { success: boolean; error?: string; amount?: number } {
        // Check ownership
        const ownershipError = validateOwnership(state, playerSlot, propertyId);
        if (ownershipError) {
            return { success: false, error: ownershipError };
        }

        const { colonies, cities } = state.getBuildingCount(propertyId);
        const property = getPropertyById(propertyId);
        if (!property) {
            return { success: false, error: 'Invalid property' };
        }

        // Calculate sell value
        let totalValue = 0;
        let remainingCount = count;

        // Sell cities first (worth more)
        if (cities > 0 && remainingCount > 0) {
            const citiesToSell = Math.min(cities, remainingCount);
            totalValue += citiesToSell * (property.hotelCost / 2);
            remainingCount -= citiesToSell;
        }

        // Then sell colonies
        if (colonies > 0 && remainingCount > 0) {
            const coloniesToSell = Math.min(colonies, remainingCount);
            totalValue += coloniesToSell * (property.houseCost / 2);
        }

        if (totalValue === 0) {
            return { success: false, error: 'No buildings to sell' };
        }

        // Remove buildings (simplified - in full implementation, would need to track individual buildings)
        // For now, we'll just give the credits
        // TODO: Implement proper building removal
        state.addCredits(playerSlot, totalValue);

        return { success: true, amount: totalValue };
    }

    /**
     * Sell property back to bank
     * Only allowed if all buildings have been sold
     */
    static sellPropertyToBank(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number
    ): { success: boolean; error?: string; amount?: number } {
        // Check ownership
        const ownershipError = validateOwnership(state, playerSlot, propertyId);
        if (ownershipError) {
            return { success: false, error: ownershipError };
        }

        // Check that all buildings are sold
        const { colonies, cities } = state.getBuildingCount(propertyId);
        if (colonies > 0 || cities > 0) {
            return { success: false, error: 'Must sell all buildings before selling property' };
        }

        // Check if property is part of a completed solar system set with improvements
        const solarSystemError = this.checkSolarSystemImprovements(state, playerSlot, propertyId);
        if (solarSystemError) {
            return { success: false, error: solarSystemError };
        }

        // Get original purchase price (with cost multiple applied)
        const basePrice = this.getPropertyPrice(state, propertyId);
        if (basePrice === 0) {
            return { success: false, error: 'Invalid property' };
        }

        const adjustedPrice = Math.floor(basePrice * state.state.settings.planetsCostMultiple);

        // Remove property from player and add credits
        state.removeProperty(playerSlot, propertyId);
        state.addCredits(playerSlot, adjustedPrice);

        return { success: true, amount: adjustedPrice };
    }

    /**
     * Check if a property purchase completes a set (solar system, spaceports, or utilities)
     * Returns information about the completed set if applicable
     */
    static checkSetCompletion(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number
    ): { completed: boolean; setType?: 'planet' | 'spaceport' | 'utility'; color?: string; propertyIds: number[]; setName?: string } {
        const property = getPropertyByAnyType(propertyId);
        if (!property) {
            return { completed: false, propertyIds: [] };
        }

        const playerProps = state.getPlayerProperties(playerSlot);

        // Check planets (solar systems)
        if (property.type === 'property') {
            const planetProperty = property as Property;
            const color = planetProperty.color;
            
            // Check if player has monopoly (owns all properties of this color)
            const hasMonopoly = RentCalculator.hasColorMonopoly(state, color, playerSlot);
            if (!hasMonopoly) {
                return { completed: false, propertyIds: [] };
            }

            // Get all properties of this color
            const allPropsOfColor = state.state.properties.filter(p => p.color === color);
            const propertyIds = allPropsOfColor.map(p => p.id);

            // Verify all properties in the set are unmortgaged
            const allUnmortgaged = propertyIds.every(propId => !state.isPropertyMortgaged(propId));
            if (!allUnmortgaged) {
                return { completed: false, propertyIds: [] };
            }

            // Generate set name based on color
            const colorNames: Record<string, string> = {
                'brown': 'Brown Solar System',
                'light-blue': 'Light Blue Solar System',
                'purple': 'Purple Solar System',
                'orange': 'Orange Solar System',
                'red': 'Red Solar System',
                'yellow': 'Yellow Solar System',
                'green': 'Green Solar System',
                'blue': 'Blue Solar System'
            };
            const setName = colorNames[color] || `${color} Solar System`;

            return {
                completed: true,
                setType: 'planet',
                color,
                propertyIds,
                setName
            };
        }

        // Check spaceports
        if (property.type === 'spaceport') {
            // Check if player owns all 4 spaceports
            const allSpaceportsOwned = SPACEPORT_PROPERTIES.every(sp => {
                const owner = state.getPropertyOwner(sp.id);
                return owner === playerSlot;
            });

            if (!allSpaceportsOwned) {
                return { completed: false, propertyIds: [] };
            }

            // Verify all spaceports are unmortgaged
            const spaceportIds = SPACEPORT_PROPERTIES.map(sp => sp.id);
            const allUnmortgaged = spaceportIds.every(propId => !state.isPropertyMortgaged(propId));
            if (!allUnmortgaged) {
                return { completed: false, propertyIds: [] };
            }

            return {
                completed: true,
                setType: 'spaceport',
                propertyIds: spaceportIds,
                setName: 'Spaceport Network'
            };
        }

        // Check utilities
        if (property.type === 'utility') {
            // Check if player owns both utilities
            const allUtilitiesOwned = UTILITY_PROPERTIES.every(u => {
                const owner = state.getPropertyOwner(u.id);
                return owner === playerSlot;
            });

            if (!allUtilitiesOwned) {
                return { completed: false, propertyIds: [] };
            }

            // Verify both utilities are unmortgaged
            const utilityIds = UTILITY_PROPERTIES.map(u => u.id);
            const allUnmortgaged = utilityIds.every(propId => !state.isPropertyMortgaged(propId));
            if (!allUnmortgaged) {
                return { completed: false, propertyIds: [] };
            }

            return {
                completed: true,
                setType: 'utility',
                propertyIds: utilityIds,
                setName: 'Utility Network'
            };
        }

        return { completed: false, propertyIds: [] };
    }
}

