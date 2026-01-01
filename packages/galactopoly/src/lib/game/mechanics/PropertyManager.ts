/**
 * Property buying, selling, and mortgaging mechanics
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { GALACTOPOLY_CONSTANTS } from '../constants/gameConstants';
import { getPropertyPrice as getPropertyPriceUtil, getMortgageValue as getMortgageValueUtil } from './propertyUtils';
import { validateOwnership } from './validationHelpers';
import { getPropertyById } from '../constants/properties';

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
}

