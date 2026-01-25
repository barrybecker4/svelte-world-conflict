/**
 * AI Building Strategy
 * Handles AI decision logic for building colonies and cities on property sets
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { BuildingManager } from '$lib/game/mechanics/BuildingManager';
import { getPropertyById } from '$lib/game/constants/properties';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import type { AiAction, AiDifficulty } from './AiDecisionMaker';

export class AiBuildingStrategy {
    /**
     * Process building decisions for an AI player
     * Returns array of building actions to be executed
     */
    static processAiBuilding(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        difficulty: AiDifficulty,
        actions: AiAction[]
    ): void {
        // Easy AI never builds
        if (difficulty === 'easy') {
            return;
        }

        // Get all buildable color groups (sets) where player has monopoly
        const buildableGroups = BuildingManager.getBuildableColorGroups(gameState, playerSlot);

        if (buildableGroups.length === 0) {
            return; // No sets to build on
        }

        // Process building for each set
        for (const group of buildableGroups) {
            this.buildOnSet(gameState, playerSlot, playerName, group.properties, difficulty, actions);
        }
    }

    /**
     * Build on a property set, following the strategy:
     * - Build on lead property (most expensive) first
     * - Keep colonies balanced across the set
     * - Continue until all have cities or cash buffer is violated
     */
    private static buildOnSet(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        propertyIds: number[],
        difficulty: AiDifficulty,
        actions: AiAction[]
    ): void {
        // Calculate required cash buffer
        const requiredBuffer = this.getRequiredCashBuffer(gameState, playerSlot, difficulty);
        const currentCash = gameState.getPlayerCredits(playerSlot);

        // Check if we can afford to build while maintaining buffer
        if (currentCash <= requiredBuffer) {
            return; // Can't build without violating cash buffer
        }

        // Find the lead property (most expensive - highest rentWithCity or price)
        const leadPropertyId = this.getLeadPropertyInSet(propertyIds);
        if (!leadPropertyId) {
            return;
        }

        // Continue building until all properties have cities or we can't afford more
        let canBuildMore = true;
        const maxIterations = 100; // Safety limit
        let iterations = 0;

        while (canBuildMore && iterations < maxIterations) {
            iterations++;
            const cashBeforeBuild = gameState.getPlayerCredits(playerSlot);

            // Check if all properties have cities
            const allHaveCities = propertyIds.every(propId => {
                const { cities } = gameState.getBuildingCount(propId);
                return cities > 0;
            });

            if (allHaveCities) {
                break; // All properties have cities, done with this set
            }

            // Determine which property to build on next
            const targetPropertyId = this.selectNextPropertyToBuild(
                propertyIds,
                leadPropertyId,
                gameState
            );

            if (!targetPropertyId) {
                canBuildMore = false;
                break;
            }

            // Get property details
            const property = getPropertyById(targetPropertyId);
            if (!property) {
                continue;
            }

            const { colonies, cities } = gameState.getBuildingCount(targetPropertyId);

            // Check if we can build a city (has 4 colonies, no city yet)
            if (colonies >= 4 && cities === 0) {
                // Check if we can afford city while maintaining buffer
                if (gameState.canAfford(playerSlot, property.hotelCost)) {
                    const remainingCash = cashBeforeBuild - property.hotelCost;
                    if (remainingCash >= requiredBuffer) {
                        const result = BuildingManager.buildCity(gameState, playerSlot, targetPropertyId);
                        if (result.success) {
                            actions.push({
                                type: 'build-city',
                                propertyId: targetPropertyId,
                                propertyName: property.name,
                                cost: result.cost,
                                message: `<strong>${playerName}</strong> builds a city on <strong>${property.name}</strong> for ${result.cost} credits`
                            });
                            continue; // Successfully built city, continue to next iteration
                        }
                    } else {
                        // Can't afford city without violating buffer
                        canBuildMore = false;
                        break;
                    }
                }
                // Can't afford city, skip this property for now
                continue;
            }

            // Check if we can build a colony
            const canBuildResult = BuildingManager.canBuild(gameState, playerSlot, targetPropertyId);
            if (!canBuildResult.canBuild) {
                // Can't build colony on this property, try next one
                continue;
            }

            // Check if we can afford to build colony while maintaining buffer
            const buildCost = property.houseCost;
            const remainingCash = cashBeforeBuild - buildCost;

            if (remainingCash < requiredBuffer) {
                canBuildMore = false;
                break; // Building would violate cash buffer
            }

            // Build colony
            const result = BuildingManager.buildColony(gameState, playerSlot, targetPropertyId);
            if (result.success) {
                actions.push({
                    type: 'build-colony',
                    propertyId: targetPropertyId,
                    propertyName: property.name,
                    cost: result.cost,
                    message: `<strong>${playerName}</strong> builds a colony on <strong>${property.name}</strong> for ${result.cost} credits`
                });
            } else {
                // Can't build for some reason, stop trying
                canBuildMore = false;
            }
        }
    }

    /**
     * Select the next property to build on
     * Strategy: Build on lead property first, then balance colonies
     */
    private static selectNextPropertyToBuild(
        propertyIds: number[],
        leadPropertyId: number,
        gameState: GalactopolyGameState
    ): number | null {
        // Get colony counts for all properties
        const colonyCounts = this.getColonyCounts(propertyIds, gameState);

        // Check if lead property needs building (doesn't have city yet)
        const leadColonies = colonyCounts.get(leadPropertyId) || 0;
        const leadBuildingCount = gameState.getBuildingCount(leadPropertyId);
        if (leadBuildingCount.cities === 0 && leadColonies < 4) {
            return leadPropertyId; // Build on lead property first
        }

        // Find property with fewest colonies (for balancing)
        let minColonies = Infinity;
        let targetPropertyId: number | null = null;

        for (const propId of propertyIds) {
            const buildingCount = gameState.getBuildingCount(propId);
            if (buildingCount.cities > 0) {
                continue; // Already has city, skip
            }

            const colonies = colonyCounts.get(propId) || 0;
            if (colonies < minColonies) {
                minColonies = colonies;
                targetPropertyId = propId;
            }
        }

        return targetPropertyId;
    }

    /**
     * Get colony counts for all properties in a set
     */
    private static getColonyCounts(
        propertyIds: number[],
        gameState: GalactopolyGameState
    ): Map<number, number> {
        const counts = new Map<number, number>();

        for (const propId of propertyIds) {
            const { colonies } = gameState.getBuildingCount(propId);
            counts.set(propId, colonies);
        }

        return counts;
    }

    /**
     * Get the lead property (most expensive) in a set
     * Uses rentWithCity as the primary metric, falls back to price
     */
    private static getLeadPropertyInSet(propertyIds: number[]): number | null {
        let leadPropertyId: number | null = null;
        let maxValue = -1;

        for (const propId of propertyIds) {
            const property = getPropertyById(propId);
            if (!property) continue;

            // Use rentWithCity as primary metric (highest rent = most valuable)
            const value = property.rentWithCity || property.price;
            if (value > maxValue) {
                maxValue = value;
                leadPropertyId = propId;
            }
        }

        return leadPropertyId;
    }

    /**
     * Calculate the required cash buffer based on difficulty
     * Medium: max($500, most expensive opponent property cost)
     * Hard: $300
     */
    private static getRequiredCashBuffer(
        gameState: GalactopolyGameState,
        playerSlot: number,
        difficulty: AiDifficulty
    ): number {
        if (difficulty === 'easy') {
            return Infinity; // Easy AI never builds, so buffer is effectively infinite
        }

        if (difficulty === 'hard') {
            return 300;
        }

        // Medium AI: max($500, most expensive opponent property cost)
        const mostExpensiveOpponentProperty = this.getMostExpensiveOpponentPropertyCost(
            gameState,
            playerSlot
        );
        return Math.max(500, mostExpensiveOpponentProperty);
    }

    /**
     * Find the most expensive property owned by any opponent
     * Returns the cost (price) of that property
     */
    private static getMostExpensiveOpponentPropertyCost(
        gameState: GalactopolyGameState,
        playerSlot: number
    ): number {
        let maxCost = 0;

        // Check all players (opponents include both AI and human players)
        for (const player of gameState.players) {
            if (player.slotIndex === playerSlot) {
                continue; // Skip self
            }

            // Get all properties owned by this opponent
            const opponentProperties = gameState.getPlayerProperties(player.slotIndex);

            for (const propId of opponentProperties) {
                // Skip mortgaged properties
                if (gameState.isPropertyMortgaged(propId)) {
                    continue;
                }

                // Get property price (with multiplier applied)
                const price = PropertyManager.getPropertyPrice(gameState, propId);
                const adjustedPrice = Math.floor(price * gameState.state.settings.planetsCostMultiple);

                if (adjustedPrice > maxCost) {
                    maxCost = adjustedPrice;
                }
            }
        }

        return maxCost;
    }
}
