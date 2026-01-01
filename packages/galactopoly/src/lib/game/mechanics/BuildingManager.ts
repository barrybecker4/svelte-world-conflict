/**
 * Building (colonies and cities) mechanics
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { getPropertyById } from '../constants/properties';
import { RentCalculator } from './RentCalculator';
import { GALACTOPOLY_CONSTANTS } from '../constants/gameConstants';
import { validateBasicBuildingRequirements } from './validationHelpers';

export class BuildingManager {
    /**
     * Check if player can build on a property
     */
    static canBuild(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number
    ): { canBuild: boolean; error?: string } {
        const basicError = validateBasicBuildingRequirements(state, playerSlot, propertyId);
        if (basicError) {
            return { canBuild: false, error: basicError };
        }

        const property = getPropertyById(propertyId)!;

        // Check if player has monopoly (all properties of same color)
        const hasMonopoly = RentCalculator.hasColorMonopoly(state, property.color, playerSlot);
        if (!hasMonopoly) {
            return { canBuild: false, error: 'You must own all properties of this color to build' };
        }

        // Check building limits
        const { colonies, cities } = state.getBuildingCount(propertyId);
        if (cities > 0) {
            return { canBuild: false, error: 'Property already has a city' };
        }
        if (colonies >= GALACTOPOLY_CONSTANTS.MAX_COLONIES) {
            return { canBuild: false, error: 'Maximum colonies reached. Build a city instead.' };
        }

        return { canBuild: true };
    }

    /**
     * Build a colony on a property
     */
    static buildColony(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number
    ): { success: boolean; error?: string; cost?: number } {
        const canBuildResult = this.canBuild(state, playerSlot, propertyId);
        if (!canBuildResult.canBuild) {
            return { success: false, error: canBuildResult.error };
        }

        const property = getPropertyById(propertyId)!; // Safe because canBuild already validated

        // Check if player can afford
        if (!state.canAfford(playerSlot, property.houseCost)) {
            return { success: false, error: 'Insufficient credits' };
        }

        // Build colony
        state.addBuilding(playerSlot, propertyId, 'colony');
        state.subtractCredits(playerSlot, property.houseCost);

        return { success: true, cost: property.houseCost };
    }

    /**
     * Build a city (replaces 4 colonies)
     */
    static buildCity(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number
    ): { success: boolean; error?: string; cost?: number } {
        const basicError = validateBasicBuildingRequirements(state, playerSlot, propertyId);
        if (basicError) {
            return { success: false, error: basicError };
        }

        const property = getPropertyById(propertyId)!; // Safe because validateBasicBuildingRequirements checked it

        // Check if has 4 colonies
        const { colonies, cities } = state.getBuildingCount(propertyId);
        if (cities > 0) {
            return { success: false, error: 'Property already has a city' };
        }
        if (colonies < GALACTOPOLY_CONSTANTS.MAX_COLONIES) {
            return { success: false, error: 'Must have 4 colonies before building a city' };
        }

        // Check if player can afford
        if (!state.canAfford(playerSlot, property.hotelCost)) {
            return { success: false, error: 'Insufficient credits' };
        }

        // Build city (replaces colonies)
        state.addBuilding(playerSlot, propertyId, 'city');
        state.subtractCredits(playerSlot, property.hotelCost);

        return { success: true, cost: property.hotelCost };
    }

    /**
     * Get all color groups where player has monopoly and can build
     */
    static getBuildableColorGroups(
        state: GalactopolyGameState,
        playerSlot: number
    ): Array<{ color: string; properties: number[] }> {
        const playerProps = state.getPlayerProperties(playerSlot);
        const buildableGroups: Array<{ color: string; properties: number[] }> = [];

        // Get unique colors from player's non-mortgaged properties
        const colorSet = new Set<string>();
        for (const propId of playerProps) {
            const property = getPropertyById(propId);
            if (property && !state.isPropertyMortgaged(propId)) {
                colorSet.add(property.color);
            }
        }

        // Check each color for monopoly
        for (const color of colorSet) {
            if (RentCalculator.hasColorMonopoly(state, color, playerSlot)) {
                const propsOfColor = playerProps.filter(propId => {
                    const prop = getPropertyById(propId);
                    return prop?.color === color && !state.isPropertyMortgaged(propId);
                });
                buildableGroups.push({ color, properties: propsOfColor });
            }
        }

        return buildableGroups;
    }

    /**
     * Sell one building (colony or city) for half price
     * Sells city first if present, otherwise sells a colony
     */
    static sellBuilding(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number
    ): { success: boolean; error?: string; amount?: number } {
        // Check ownership
        const property = getPropertyById(propertyId);
        if (!property) {
            return { success: false, error: 'Invalid property' };
        }

        const owner = state.getPropertyOwner(propertyId);
        if (owner === undefined || owner !== playerSlot) {
            return { success: false, error: 'You do not own this property' };
        }

        // Check if mortgaged
        if (state.isPropertyMortgaged(propertyId)) {
            return { success: false, error: 'Cannot sell buildings on mortgaged property' };
        }

        const { colonies, cities } = state.getBuildingCount(propertyId);

        // Check if has buildings
        if (colonies === 0 && cities === 0) {
            return { success: false, error: 'No buildings to sell' };
        }

        // Calculate sell value - sell city first if present
        let sellAmount = 0;
        
        // Get buildings array directly from state to ensure we're modifying the actual state
        if (!state.state.buildings[playerSlot]) {
            return { success: false, error: 'No buildings found' };
        }
        
        const buildings = state.state.buildings[playerSlot];
        const building = buildings.find(b => b.propertyId === propertyId);

        if (!building) {
            return { success: false, error: 'Building not found' };
        }

        if (cities > 0) {
            // Sell city - get half of hotel cost
            sellAmount = Math.floor(property.hotelCost / 2);
            // Remove city building entry
            const index = buildings.findIndex(b => b.propertyId === propertyId);
            if (index !== -1) {
                buildings.splice(index, 1);
            }
        } else if (colonies > 0) {
            // Sell one colony - get half of house cost
            sellAmount = Math.floor(property.houseCost / 2);
            // Decrease colony count
            if (building.count > 1) {
                building.count -= 1;
            } else {
                // Remove building entry if no colonies left
                const index = buildings.findIndex(b => b.propertyId === propertyId);
                if (index !== -1) {
                    buildings.splice(index, 1);
                }
            }
        }

        // Add credits
        state.addCredits(playerSlot, sellAmount);

        return { success: true, amount: sellAmount };
    }
}

