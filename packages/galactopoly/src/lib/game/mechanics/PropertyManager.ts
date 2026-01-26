/**
 * Property buying, selling, and mortgaging mechanics
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { GALACTOPOLY_CONSTANTS } from '../constants/gameConstants';
import { getPropertyPrice as getPropertyPriceUtil, getMortgageValue as getMortgageValueUtil, getPropertyByAnyType } from './propertyUtils';
import { validateOwnership } from './validationHelpers';
import { getPropertyById } from '../constants/properties';
import { RentCalculator } from './RentCalculator';
import { PropertyValidation } from './PropertyValidation';
import { PropertySetManager } from './PropertySetManager';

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
        const price = this.getPropertyPrice(propertyId);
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
    static getPropertyPrice(propertyId: number): number {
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
        const solarSystemError = PropertyValidation.checkSolarSystemImprovements(state, playerSlot, propertyId);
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

        // Check if has buildings
        if (colonies === 0 && cities === 0) {
            return { success: false, error: 'No buildings to sell' };
        }

        // Get buildings array directly from state
        if (!state.state.buildings[playerSlot]) {
            return { success: false, error: 'No buildings found' };
        }

        const buildings = state.state.buildings[playerSlot];
        const building = buildings.find(b => b.propertyId === propertyId);
        if (!building) {
            return { success: false, error: 'Building not found' };
        }

        // Calculate sell value and remove buildings
        let totalValue = 0;
        let remainingCount = count;

        // Sell cities first (worth more)
        if (cities > 0 && remainingCount > 0) {
            const citiesToSell = Math.min(cities, remainingCount);
            totalValue += citiesToSell * Math.floor(property.hotelCost / 2);
            
            // Convert cities back to colonies
            for (let i = 0; i < citiesToSell; i++) {
                if (building.type === 'city') {
                    building.type = 'colony';
                    building.count = GALACTOPOLY_CONSTANTS.MAX_COLONIES;
                }
            }
            remainingCount -= citiesToSell;
        }

        // Then sell colonies
        if (remainingCount > 0 && building.type === 'colony') {
            const coloniesToSell = Math.min(building.count, remainingCount);
            totalValue += coloniesToSell * Math.floor(property.houseCost / 2);
            
            // Decrease colony count
            building.count -= coloniesToSell;
            
            // Remove building entry if no colonies left
            if (building.count === 0) {
                const index = buildings.findIndex(b => b.propertyId === propertyId);
                if (index !== -1) {
                    buildings.splice(index, 1);
                }
            }
        }

        if (totalValue === 0) {
            return { success: false, error: 'No buildings to sell' };
        }

        // Add credits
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
        const solarSystemError = PropertyValidation.checkSolarSystemImprovements(state, playerSlot, propertyId);
        if (solarSystemError) {
            return { success: false, error: solarSystemError };
        }

        // Get original purchase price (with cost multiple applied)
        const basePrice = this.getPropertyPrice(propertyId);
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
        return PropertySetManager.checkSetCompletion(state, playerSlot, propertyId);
    }
}

