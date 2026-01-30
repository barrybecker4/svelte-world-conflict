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
import { AuctionManager } from '$lib/game/mechanics/AuctionManager';
import { AiAuctionStrategy } from './AiAuctionStrategy';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { logger } from 'multiplayer-framework/shared';
import { AiDecisionMaker, type AiAction } from './AiDecisionMaker';
import { getPropertyByAnyType } from '$lib/game/mechanics/propertyUtils';
import { formatCredits } from '$lib/utils/formatUtils';
import { formatPlayerNameForLog, formatPropertyNameForLog } from '$lib/utils/logMessageUtils';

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
            message: `${formatPlayerNameForLog(playerName, playerSlot)} lands on Go to Interstellar Prison and is sent to prison`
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
     * Start an auction (after AI declines or cannot buy) and process AI bids.
     * If only one player remains after AI bids, ends the auction.
     */
    private static startAuctionAndProcessAiBids(
        gameState: GalactopolyGameState,
        propertyId: number,
        propertyName: string | undefined,
        originalLanderSlot: number,
        playerName: string,
        actions: AiAction[]
    ): void {
        const auctionResult = AuctionManager.startAuction(gameState, propertyId, originalLanderSlot);
        if (!auctionResult.success) {
            return;
        }

        actions.push({
            type: 'auction-start',
            message: `Auction started for ${formatPropertyNameForLog(propertyName ?? 'property', propertyId)}! Starting bid: 1 credit`
        });

        const aiResult = AiAuctionStrategy.processAiAuctionBids(gameState);
        for (const event of aiResult.events) {
            actions.push({
                type: event.type as AiAction['type'],
                message: event.message
            });
        }

        const shouldEndAuction = AuctionManager.checkOnlyOnePlayerRemaining(gameState);
        if (shouldEndAuction) {
            const endResult = AuctionManager.endAuction(gameState);
            if (endResult.success && endResult.winnerSlot !== undefined) {
                const winner = gameState.getPlayerBySlot(endResult.winnerSlot);
                const winnerName = winner?.name ?? 'Player';
                const winningBid = endResult.winningBid ?? 0;
                actions.push({
                    type: 'auction-end',
                    message: `${formatPlayerNameForLog(winnerName, endResult.winnerSlot)} wins the auction for <strong>${winningBid} credits</strong>`
                });
            }
        }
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
                message: `${formatPlayerNameForLog(playerName, playerSlot)} cannot buy ${formatPropertyNameForLog(decision.propertyName ?? 'property', decision.propertyId)}: ${result.error}`
            });
            this.startAuctionAndProcessAiBids(
                gameState,
                decision.propertyId,
                decision.propertyName,
                playerSlot,
                playerName,
                actions
            );
        }
    }

    /**
     * Sell all buildings on a property and record the action
     */
    private static sellBuildingsOnProperty(
        gameState: GalactopolyGameState,
        playerSlot: number,
        propertyId: number,
        liquidationActions: string[]
    ): number {
        let raised = 0;
        
        if (gameState.isPropertyMortgaged(propertyId)) {
            return raised;
        }

        while (true) {
            const { colonies, cities } = gameState.getBuildingCount(propertyId);
            if (colonies === 0 && cities === 0) {
                break;
            }

            const result = BuildingManager.sellBuilding(gameState, playerSlot, propertyId);
            if (result.success && result.amount) {
                raised += result.amount;
                const property = getPropertyByAnyType(propertyId);
                const propertyName = property?.name || 'property';
                const buildingType = cities > 0 ? 'city' : 'colony';
                liquidationActions.push(`sells a ${buildingType} on <strong>${propertyName}</strong> for ${formatCredits(result.amount)}`);
            } else {
                break;
            }
        }

        return raised;
    }

    /**
     * Sell all buildings across all properties
     */
    private static sellAllBuildings(
        gameState: GalactopolyGameState,
        playerSlot: number,
        targetAmount: number,
        liquidationActions: string[]
    ): { totalRaised: number; targetReached: boolean } {
        let totalRaised = 0;
        const playerProperties = gameState.getPlayerProperties(playerSlot);

        for (const propertyId of playerProperties) {
            totalRaised += this.sellBuildingsOnProperty(gameState, playerSlot, propertyId, liquidationActions);
            
            if (gameState.getPlayerCredits(playerSlot) >= targetAmount) {
                return { totalRaised, targetReached: true };
            }
        }

        return { totalRaised, targetReached: false };
    }

    /**
     * Sell unimproved properties to the bank
     */
    private static sellUnimprovedProperties(
        gameState: GalactopolyGameState,
        playerSlot: number,
        targetAmount: number,
        liquidationActions: string[],
        soldToBankNames?: string[]
    ): { totalRaised: number; targetReached: boolean } {
        let totalRaised = 0;
        const propertiesToSell = gameState.getPlayerProperties(playerSlot);

        for (const propertyId of propertiesToSell) {
            const { colonies, cities } = gameState.getBuildingCount(propertyId);
            if (colonies > 0 || cities > 0 || gameState.isPropertyMortgaged(propertyId)) {
                continue;
            }

            const result = PropertyManager.sellPropertyToBank(gameState, playerSlot, propertyId);
            if (result.success && result.amount) {
                totalRaised += result.amount;
                const property = getPropertyByAnyType(propertyId);
                const propertyName = property?.name || 'property';
                liquidationActions.push(`sells <strong>${propertyName}</strong> for ${formatCredits(result.amount)}`);
                soldToBankNames?.push(propertyName);

                if (gameState.getPlayerCredits(playerSlot) >= targetAmount) {
                    return { totalRaised, targetReached: true };
                }
            }
        }

        return { totalRaised, targetReached: false };
    }

    /**
     * Mortgage unimproved properties
     */
    private static mortgageProperties(
        gameState: GalactopolyGameState,
        playerSlot: number,
        targetAmount: number,
        liquidationActions: string[],
        mortgagedNames?: string[]
    ): number {
        let totalRaised = 0;
        const propertiesToMortgage = gameState.getPlayerProperties(playerSlot);

        for (const propertyId of propertiesToMortgage) {
            if (gameState.isPropertyMortgaged(propertyId)) {
                continue;
            }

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
                mortgagedNames?.push(propertyName);

                if (gameState.getPlayerCredits(playerSlot) >= targetAmount) {
                    return totalRaised;
                }
            }
        }

        return totalRaised;
    }

    /**
     * Liquidate assets (sell all buildings, then properties, then mortgage) to raise credits.
     * When forRentMessage is true, does not push liquidation log actions and returns details for inclusion in rent message.
     */
    static liquidateAssets(
        gameState: GalactopolyGameState,
        playerSlot: number,
        targetAmount: number,
        actions: AiAction[],
        playerName: string,
        forRentMessage?: boolean
    ): number | { totalRaised: number; soldToBankNames: string[]; mortgagedNames: string[] } {
        const liquidationActions: string[] = [];
        const soldToBankNames: string[] = [];
        const mortgagedNames: string[] = [];
        const collectDetails = !!forRentMessage;

        // Step 1: Sell all buildings
        const buildingsResult = this.sellAllBuildings(gameState, playerSlot, targetAmount, liquidationActions);
        if (buildingsResult.targetReached) {
            if (!collectDetails && liquidationActions.length > 0) {
                actions.push({
                    type: 'none',
                    message: `${formatPlayerNameForLog(playerName, playerSlot)} ${liquidationActions.join(', ')}`
                });
            }
            return collectDetails
                ? { totalRaised: buildingsResult.totalRaised, soldToBankNames, mortgagedNames }
                : buildingsResult.totalRaised;
        }

        // Step 2: Sell unimproved properties
        const propertiesResult = this.sellUnimprovedProperties(
            gameState,
            playerSlot,
            targetAmount,
            liquidationActions,
            collectDetails ? soldToBankNames : undefined
        );
        const totalRaised = buildingsResult.totalRaised + propertiesResult.totalRaised;

        if (propertiesResult.targetReached) {
            if (!collectDetails && liquidationActions.length > 0) {
                actions.push({
                    type: 'none',
                    message: `${formatPlayerNameForLog(playerName, playerSlot)} ${liquidationActions.join(', ')}`
                });
            }
            return collectDetails
                ? { totalRaised, soldToBankNames, mortgagedNames }
                : totalRaised;
        }

        // Step 3: Mortgage properties
        const mortgageRaised = this.mortgageProperties(
            gameState,
            playerSlot,
            targetAmount,
            liquidationActions,
            collectDetails ? mortgagedNames : undefined
        );
        const finalTotal = totalRaised + mortgageRaised;

        if (!collectDetails && liquidationActions.length > 0) {
            actions.push({
                type: 'none',
                message: `${formatPlayerNameForLog(playerName, playerSlot)} ${liquidationActions.join(', ')}`
            });
        }

        return collectDetails ? { totalRaised: finalTotal, soldToBankNames, mortgagedNames } : finalTotal;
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
                decision.message = `${formatPlayerNameForLog(playerName, playerSlot)} pays ${formatPlayerNameForLog(ownerName, decision.ownerSlot)} ${formatCredits(decision.rent)} credits in rent for ${formatPropertyNameForLog(propertyName, decision.propertyId)}`;
            }
            actions.push(decision);
        } else {
            const liquidationResult = this.liquidateAssets(
                gameState,
                playerSlot,
                decision.rent,
                actions,
                playerName,
                true
            );
            const totalRaised = typeof liquidationResult === 'number' ? liquidationResult : liquidationResult.totalRaised;
            const soldToBankNames = typeof liquidationResult === 'number' ? [] : liquidationResult.soldToBankNames;
            const mortgagedNames = typeof liquidationResult === 'number' ? [] : liquidationResult.mortgagedNames;

            // Try to pay rent again after liquidation
            if (gameState.canAfford(playerSlot, decision.rent)) {
                gameState.subtractCredits(playerSlot, decision.rent);
                gameState.addCredits(decision.ownerSlot, decision.rent);

                const owner = gameState.getPlayerBySlot(decision.ownerSlot);
                const ownerName = owner?.name || `Player ${decision.ownerSlot + 1}`;
                const propertyName = decision.propertyName || 'property';
                const parts: string[] = [];
                if (soldToBankNames.length > 0) {
                    parts.push(`by selling ${soldToBankNames.join(' and ')} to the bank`);
                }
                if (mortgagedNames.length > 0) {
                    parts.push(`mortgaging ${mortgagedNames.join(' and ')}`);
                }
                const liquidationPhrase = parts.length > 0 ? ` (${parts.join(' and ')}) ` : ' ';

                if (totalRaised > 0) {
                    actions.push({
                        type: 'pay-rent',
                        propertyId: decision.propertyId,
                        rent: decision.rent,
                        ownerSlot: decision.ownerSlot,
                        message: `${formatPlayerNameForLog(playerName, playerSlot)} sells assets to raise ${totalRaised} credits${liquidationPhrase}and pays rent of ${decision.rent} credits to ${formatPlayerNameForLog(ownerName, decision.ownerSlot)} after landing on ${formatPropertyNameForLog(propertyName, decision.propertyId)}`
                    });
                } else {
                    actions.push({
                        ...decision,
                        message: `${formatPlayerNameForLog(playerName, playerSlot)} pays ${formatPlayerNameForLog(ownerName, decision.ownerSlot)} ${formatCredits(decision.rent)} credits in rent for ${formatPropertyNameForLog(propertyName, decision.propertyId)} after landing on ${formatPropertyNameForLog(propertyName, decision.propertyId)}`
                    });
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
                const propertyName = decision.propertyName || 'property';
                const bankruptcyMessage = `${formatPlayerNameForLog(playerName, playerSlot)} went bankrupt after landing on ${formatPropertyNameForLog(propertyName, decision.propertyId)}. The rent was ${formatCredits(decision.rent)} credits, but they only had ${formatCredits(availableCredits)} credits. All their properties are returned to the bank.`;
                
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
                message: `${formatPlayerNameForLog(playerName, playerSlot)} draws <strong>${card.title}</strong>: ${card.description}`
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
                message: `${formatPlayerNameForLog(playerName, playerSlot)} pays ${result.amount} credits in ${taxName}`
            });
        } else {
            actions.push({
                ...decision,
                taxAmount: result.amount,
                message: `${formatPlayerNameForLog(playerName, playerSlot)} cannot pay tax: ${result.error}`
            });
        }
    }

    /**
     * Handle build colony action
     */
    private static async handleBuildColony(
        _gameState: GalactopolyGameState,
        _playerSlot: number,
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
        _gameState: GalactopolyGameState,
        _playerSlot: number,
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
                if (decision.propertyId !== undefined) {
                    this.startAuctionAndProcessAiBids(
                        gameState,
                        decision.propertyId,
                        decision.propertyName,
                        playerSlot,
                        playerName,
                        actions
                    );
                }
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

