/**
 * Building (colonies and cities) mechanics
 */
import type { GalactopolyGameState } from '../state/GalactopolyGameState';
import { getPropertyById } from '../constants/properties';
import { RentCalculator } from './RentCalculator';
import { GALACTOPOLY_CONSTANTS } from '../constants/gameConstants';

export class BuildingManager {
    /**
     * Check if player can build on a property
     */
    static canBuild(
        state: GalactopolyGameState,
        playerSlot: number,
        propertyId: number
    ): { canBuild: boolean; error?: string } {
        // Check ownership
        const owner = state.getPropertyOwner(propertyId);
        if (owner !== playerSlot) {
            return { canBuild: false, error: 'You do not own this property' };
        }

        // Check if mortgaged
        if (state.isPropertyMortgaged(propertyId)) {
            return { canBuild: false, error: 'Cannot build on mortgaged property' };
        }

        const property = getPropertyById(propertyId);
        if (!property) {
            return { canBuild: false, error: 'Invalid property' };
        }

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

        const property = getPropertyById(propertyId);
        if (!property) {
            return { success: false, error: 'Invalid property' };
        }

        const { colonies } = state.getBuildingCount(propertyId);
        if (colonies >= GALACTOPOLY_CONSTANTS.MAX_COLONIES) {
            return { success: false, error: 'Maximum colonies reached' };
        }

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
        // Check ownership
        const owner = state.getPropertyOwner(propertyId);
        if (owner !== playerSlot) {
            return { success: false, error: 'You do not own this property' };
        }

        if (state.isPropertyMortgaged(propertyId)) {
            return { success: false, error: 'Cannot build on mortgaged property' };
        }

        const property = getPropertyById(propertyId);
        if (!property) {
            return { success: false, error: 'Invalid property' };
        }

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
        const colorGroups: Record<string, number[]> = {};

        // Group properties by color
        for (const propId of playerProps) {
            const property = getPropertyById(propId);
            if (property && !state.isPropertyMortgaged(propId)) {
                if (!colorGroups[property.color]) {
                    colorGroups[property.color] = [];
                }
                colorGroups[property.color].push(propId);
            }
        }

        // Check which groups are complete (monopoly)
        const buildableGroups: Array<{ color: string; properties: number[] }> = [];
        for (const [color, props] of Object.entries(colorGroups)) {
            const allPropsOfColor = state.state.properties.filter(p => p.color === color);
            if (allPropsOfColor.every(p => props.includes(p.id))) {
                buildableGroups.push({ color, properties: props });
            }
        }

        return buildableGroups;
    }
}

