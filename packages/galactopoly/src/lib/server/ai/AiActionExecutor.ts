/**
 * AI Action Executor
 * Shared utilities for executing AI actions and managing game state
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import { BuildingManager } from '$lib/game/mechanics/BuildingManager';
import { CardManager } from '$lib/game/mechanics/CardManager';
import { TaxManager } from '$lib/game/mechanics/TaxManager';
import { LandingHandler } from '$lib/game/mechanics/LandingHandler';
import { TurnManager } from '$lib/game/mechanics/TurnManager';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { logger } from 'multiplayer-framework/shared';
import { AiDecisionMaker, type AiAction } from './AiDecisionMaker';
import { getPropertyByAnyType } from '$lib/game/mechanics/propertyUtils';
import { formatCredits } from '$lib/utils/formatUtils';

export class AiActionExecutor {
    /**
     * Persist game state and notify clients via WebSocket
     */
    static async persistAndNotify(
        gameState: GalactopolyGameState,
        gameId: string,
        gameStorage: GameStorage
    ): Promise<void> {
        // Save game state (strongly consistent for ACTIVE games)
        const game = await gameStorage.getGameStrong(gameId);
        if (game) {
            const expectedLastUpdateAt = game.lastUpdateAt;
            game.gameState = gameState.toJSON();
            await gameStorage.saveGameStrong(game, expectedLastUpdateAt);
        }

        // Broadcast update
        try {
            await WebSocketNotifications.notifyGameUpdate(gameId, gameState.toJSON());
        } catch (wsError) {
            logger.warn('WebSocket notification failed:', wsError);
        }
    }

    /**
     * Handle landing on "go to prison" space
     * Puts player in jail, sets position to prison, and resets doubles count
     */
    static handleGoToPrisonSpace(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        actions: AiAction[]
    ): { newPosition: number; isDiagonal: boolean } {
        gameState.putPlayerInJail(playerSlot);
        const prisonPosition = 0;
        gameState.setPlayerPosition(playerSlot, prisonPosition);
        gameState.state.doublesCount = 0; // Reset doubles count so turn can end
        actions.push({
            type: 'none',
            message: `${playerName} lands on Go to Interstellar Prison and is sent to prison`
        });
        return { newPosition: prisonPosition, isDiagonal: true };
    }

    /**
     * Handle normal landing on a space
     * Processes landing action, makes AI decision, and executes it
     */
    static async handleNormalLanding(
        gameState: GalactopolyGameState,
        playerSlot: number,
        playerName: string,
        newPosition: number,
        rollTotal: number,
        passedHyperwarp: boolean,
        actions: AiAction[]
    ): Promise<void> {
        const landingAction = LandingHandler.handleLanding(gameState, playerSlot, newPosition, rollTotal);
        landingAction.passedHyperwarp = passedHyperwarp;
        const decision = AiDecisionMaker.makeDecision(gameState, playerSlot, landingAction);
        await this.executeDecision(gameState, playerSlot, decision, actions, playerName);
    }

    /**
     * Handle buy property action
     */
    private static async handleBuyProperty(
        gameState: GalactopolyGameState,
        playerSlot: number,
        decision: AiAction,
        actions: AiAction[],
        playerName: string
    ): Promise<void> {
        if (!decision.propertyId) return;

        const result = PropertyManager.buyProperty(gameState, playerSlot, decision.propertyId);
        if (result.success) {
            actions.push(decision);
        } else {
            actions.push({
                type: 'decline-property',
                propertyId: decision.propertyId,
                propertyName: decision.propertyName,
                message: `<strong>${playerName}</strong> cannot buy <strong>${decision.propertyName}</strong>: ${result.error}`
            });
        }
    }

    /**
     * Liquidate assets (sell all buildings, then properties, then mortgage) to raise credits
     * Returns the total amount raised
     */
    private static liquidateAssets(
        gameState: GalactopolyGameState,
        playerSlot: number,
        targetAmount: number,
        actions: AiAction[],
        playerName: string
    ): number {
        let totalRaised = 0;
        const liquidationActions: string[] = [];
        const playerProperties = gameState.getPlayerProperties(playerSlot);

        // Step 1: Sell all buildings (planetary improvements)
        for (const propertyId of playerProperties) {
            // Skip mortgaged properties (can't sell buildings on them)
            if (gameState.isPropertyMortgaged(propertyId)) {
                continue;
            }

            // Keep selling buildings until none remain
            while (true) {
                const { colonies, cities } = gameState.getBuildingCount(propertyId);
                if (colonies === 0 && cities === 0) {
                    break; // No more buildings on this property
                }

                const result = BuildingManager.sellBuilding(gameState, playerSlot, propertyId);
                if (result.success && result.amount) {
                    totalRaised += result.amount;
                    const property = getPropertyByAnyType(propertyId);
                    const propertyName = property?.name || 'property';
                    const buildingType = cities > 0 ? 'city' : 'colony';
                    liquidationActions.push(`sells a ${buildingType} on <strong>${propertyName}</strong> for ${formatCredits(result.amount)}`);
                    // Stop if we've raised enough
                    if (gameState.getPlayerCredits(playerSlot) >= targetAmount) {
                        if (liquidationActions.length > 0) {
                            actions.push({
                                type: 'none',
                                message: `<strong>${playerName}</strong> ${liquidationActions.join(', ')}`
                            });
                        }
                        return totalRaised;
                    }
                } else {
                    // Can't sell more buildings on this property
                    break;
                }
            }
        }

        // Step 2: Sell properties (only if all buildings are sold)
        // Get fresh list of properties (in case any were affected during step 1)
        const propertiesToSell = gameState.getPlayerProperties(playerSlot);
        
        for (const propertyId of propertiesToSell) {
            // Check if property has buildings (shouldn't happen after step 1, but check anyway)
            const { colonies, cities } = gameState.getBuildingCount(propertyId);
            if (colonies > 0 || cities > 0) {
                continue; // Skip properties with buildings
            }

            // Check if mortgaged (can't sell mortgaged properties)
            if (gameState.isPropertyMortgaged(propertyId)) {
                continue;
            }

            const result = PropertyManager.sellPropertyToBank(gameState, playerSlot, propertyId);
            if (result.success && result.amount) {
                totalRaised += result.amount;
                const property = getPropertyByAnyType(propertyId);
                const propertyName = property?.name || 'property';
                liquidationActions.push(`sells <strong>${propertyName}</strong> for ${formatCredits(result.amount)}`);
                // Stop if we've raised enough
                if (gameState.getPlayerCredits(playerSlot) >= targetAmount) {
                    if (liquidationActions.length > 0) {
                        actions.push({
                            type: 'none',
                            message: `<strong>${playerName}</strong> ${liquidationActions.join(', ')}`
                        });
                    }
                    return totalRaised;
                }
            }
        }

        // Step 3: Mortgage properties if still need more credits
        const propertiesToMortgage = gameState.getPlayerProperties(playerSlot);
        for (const propertyId of propertiesToMortgage) {
            // Check if already mortgaged
            if (gameState.isPropertyMortgaged(propertyId)) {
                continue;
            }

            // Check if property has buildings (can't mortgage with buildings)
            const { colonies, cities } = gameState.getBuildingCount(propertyId);
            if (colonies > 0 || cities > 0) {
                continue;
            }

            const result = PropertyManager.mortgageProperty(gameState, playerSlot, propertyId);
            if (result.success && result.amount) {
                totalRaised += result.amount;
                const property = getPropertyByAnyType(propertyId);
                const propertyName = property?.name || 'property';
                liquidationActions.push(`mortgages <strong>${propertyName}</strong> for ${formatCredits(result.amount)}`);
                // Stop if we've raised enough
                if (gameState.getPlayerCredits(playerSlot) >= targetAmount) {
                    if (liquidationActions.length > 0) {
                        actions.push({
                            type: 'none',
                            message: `<strong>${playerName}</strong> ${liquidationActions.join(', ')}`
                        });
                    }
                    return totalRaised;
                }
            }
        }

        // Log all liquidation actions if any were taken
        if (liquidationActions.length > 0) {
            actions.push({
                type: 'none',
                message: `<strong>${playerName}</strong> ${liquidationActions.join(', ')}`
            });
        }

        return totalRaised;
    }

    /**
     * Handle pay rent action
     */
    private static async handlePayRent(
        gameState: GalactopolyGameState,
        playerSlot: number,
        decision: AiAction,
        actions: AiAction[],
        playerName: string
    ): Promise<void> {
        if (!decision.propertyId || decision.rent === undefined || decision.ownerSlot === undefined) {
            return;
        }

        if (gameState.canAfford(playerSlot, decision.rent)) {
            gameState.subtractCredits(playerSlot, decision.rent);
            gameState.addCredits(decision.ownerSlot, decision.rent);
            // Ensure message is set for logging
            if (!decision.message) {
                const owner = gameState.getPlayerBySlot(decision.ownerSlot);
                const ownerName = owner?.name || `Player ${decision.ownerSlot + 1}`;
                const propertyName = decision.propertyName || 'property';
                decision.message = `<strong>${playerName}</strong> pays <strong>${ownerName}</strong> ${formatCredits(decision.rent)} credits in rent for <strong>${propertyName}</strong>`;
            }
            actions.push(decision);
        } else {
            // Try to liquidate assets to pay the rent
            const totalRaised = this.liquidateAssets(
                gameState,
                playerSlot,
                decision.rent,
                actions,
                playerName
            );

            // Try to pay rent again after liquidation
            if (gameState.canAfford(playerSlot, decision.rent)) {
                gameState.subtractCredits(playerSlot, decision.rent);
                gameState.addCredits(decision.ownerSlot, decision.rent);
                
                if (totalRaised > 0) {
                    actions.push({
                        type: 'pay-rent',
                        propertyId: decision.propertyId,
                        rent: decision.rent,
                        ownerSlot: decision.ownerSlot,
                        message: `<strong>${playerName}</strong> sells assets to raise ${totalRaised} credits and pays rent of ${decision.rent} credits`
                    });
                } else {
                    actions.push(decision);
                }
            } else {
                // Still can't afford - pay what they can and go bankrupt
                const availableCredits = gameState.getPlayerCredits(playerSlot);
                const amountPaid = Math.max(0, availableCredits);
                
                if (amountPaid > 0) {
                    gameState.subtractCredits(playerSlot, amountPaid);
                    gameState.addCredits(decision.ownerSlot, amountPaid);
                }
                
                // Player goes bankrupt - eliminate them
                TurnManager.eliminatePlayer(gameState, playerSlot);
                
                // Create bankruptcy action with detailed message
                const owner = gameState.getPlayerBySlot(decision.ownerSlot);
                const ownerName = owner?.name || `Player ${decision.ownerSlot + 1}`;
                const propertyName = decision.propertyName || 'property';
                const bankruptcyMessage = `<strong>${playerName}</strong> cannot afford rent of ${formatCredits(decision.rent)} credits to <strong>${ownerName}</strong> for <strong>${propertyName}</strong> after selling all assets. ${amountPaid > 0 ? `Pays ${formatCredits(amountPaid)} credits. ` : ''}<strong>${playerName}</strong> goes bankrupt and is eliminated.`;
                
                actions.push({
                    type: 'bankrupt',
                    propertyId: decision.propertyId,
                    rent: decision.rent,
                    ownerSlot: decision.ownerSlot,
                    message: bankruptcyMessage
                });
            }
        }
    }

    /**
     * Handle draw card action
     */
    private static async handleDrawCard(
        gameState: GalactopolyGameState,
        playerSlot: number,
        decision: AiAction,
        actions: AiAction[],
        playerName: string
    ): Promise<void> {
        if (!decision.cardType) return;

        const card = CardManager.drawCard(gameState, decision.cardType);

        const result = CardManager.executeCardAction(gameState, playerSlot, card);
        if (result.success) {
            actions.push({
                type: 'draw-card',
                cardType: decision.cardType,
                message: `<strong>${playerName}</strong> draws <strong>${card.title}</strong>: ${card.description}`
            });
        }
    }

    /**
     * Handle pay tax action
     */
    private static async handlePayTax(
        gameState: GalactopolyGameState,
        playerSlot: number,
        decision: AiAction,
        actions: AiAction[],
        playerName: string
    ): Promise<void> {
        if (!decision.taxType) return;

        const result = decision.taxType === 'wealth-tax'
            ? TaxManager.payWealthTax(gameState, playerSlot)
            : TaxManager.payLuxuryTax(gameState, playerSlot);

        const taxName = decision.taxType === 'wealth-tax' ? 'Wealth Tax' : 'Luxury Tax';
        
        if (result.success) {
            actions.push({
                ...decision,
                taxAmount: result.amount,
                message: `<strong>${playerName}</strong> pays ${result.amount} credits in ${taxName}`
            });
        } else {
            actions.push({
                ...decision,
                taxAmount: result.amount,
                message: `<strong>${playerName}</strong> cannot pay tax: ${result.error}`
            });
        }
    }

    /**
     * Handle build colony action
     */
    private static async handleBuildColony(
        gameState: GalactopolyGameState,
        playerSlot: number,
        decision: AiAction,
        actions: AiAction[]
    ): Promise<void> {
        if (!decision.propertyId) return;

        // Building was already executed by AiBuildingStrategy, just add the action
        actions.push(decision);
    }

    /**
     * Handle build city action
     */
    private static async handleBuildCity(
        gameState: GalactopolyGameState,
        playerSlot: number,
        decision: AiAction,
        actions: AiAction[]
    ): Promise<void> {
        if (!decision.propertyId) return;

        // Building was already executed by AiBuildingStrategy, just add the action
        actions.push(decision);
    }

    /**
     * Execute an AI decision
     */
    static async executeDecision(
        gameState: GalactopolyGameState,
        playerSlot: number,
        decision: AiAction,
        actions: AiAction[],
        playerName: string
    ): Promise<void> {
        switch (decision.type) {
            case 'buy-property':
                await this.handleBuyProperty(gameState, playerSlot, decision, actions, playerName);
                break;

            case 'pay-rent':
                await this.handlePayRent(gameState, playerSlot, decision, actions, playerName);
                break;

            case 'draw-card':
                await this.handleDrawCard(gameState, playerSlot, decision, actions, playerName);
                break;

            case 'decline-property':
                actions.push(decision);
                break;

            case 'pay-tax':
                await this.handlePayTax(gameState, playerSlot, decision, actions, playerName);
                break;

            case 'build-colony':
                await this.handleBuildColony(gameState, playerSlot, decision, actions);
                break;

            case 'build-city':
                await this.handleBuildCity(gameState, playerSlot, decision, actions);
                break;

            default:
                // No action needed
                break;
        }
    }
}

