/**
 * Property buying, selling, and mortgaging mechanics
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { getPropertyById } from '../constants/properties';
import { SPACEPORT_PROPERTIES, UTILITY_PROPERTIES } from '../constants/boardLayout';
import { GALACTOPOLY_CONSTANTS } from '../constants/gameConstants';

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
     * Get property price (with cost multiple applied)
     */
    static getPropertyPrice(state: GalactopolyGameState, propertyId: number): number {
        const property = getPropertyById(propertyId);
        if (property) {
            return property.price;
        }

        const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.id === propertyId);
        if (spaceport) {
            return spaceport.price;
        }

        const utility = UTILITY_PROPERTIES.find(u => u.id === propertyId);
        if (utility) {
            return utility.price;
        }

        return 0;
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
        const owner = state.getPropertyOwner(propertyId);
        if (owner !== playerSlot) {
            return { success: false, error: 'You do not own this property' };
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

        // Get mortgage value
        const amount = this.getMortgageValue(propertyId);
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
        const owner = state.getPropertyOwner(propertyId);
        if (owner !== playerSlot) {
            return { success: false, error: 'You do not own this property' };
        }

        // Check if mortgaged
        if (!state.isPropertyMortgaged(propertyId)) {
            return { success: false, error: 'Property is not mortgaged' };
        }

        // Calculate unmortgage cost (mortgage value + 10% interest)
        const mortgageValue = this.getMortgageValue(propertyId);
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
        const property = getPropertyById(propertyId);
        if (property) {
            return property.mortgageValue;
        }

        const spaceport = SPACEPORT_PROPERTIES.find(sp => sp.id === propertyId);
        if (spaceport) {
            return spaceport.mortgageValue;
        }

        const utility = UTILITY_PROPERTIES.find(u => u.id === propertyId);
        if (utility) {
            return utility.mortgageValue;
        }

        return 0;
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
        const owner = state.getPropertyOwner(propertyId);
        if (owner !== playerSlot) {
            return { success: false, error: 'You do not own this property' };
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
}

