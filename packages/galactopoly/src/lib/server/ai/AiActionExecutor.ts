/**
 * AI Action Executor
 * Shared utilities for executing AI actions and managing game state
 */
import type { GalactopolyGameState } from '#lib/game/state/GalactopolyGameState.js';
import { PropertyManager } from '#lib/game/mechanics/PropertyManager.js';
import { BuildingManager } from '#lib/game/mechanics/BuildingManager.js';
import { CardManager } from '#lib/game/mechanics/CardManager.js';
import { TaxManager } from '#lib/game/mechanics/TaxManager.js';
import { LandingHandler, type LandingAction } from '#lib/game/mechanics/LandingHandler.js';
import { TurnManager } from '#lib/game/mechanics/TurnManager.js';
import { AuctionManager } from '#lib/game/mechanics/AuctionManager.js';
import { AiAuctionStrategy } from '#lib/game/ai/AiAuctionStrategy.js';
import { GameStorage } from '#lib/server/storage/GameStorage.js';
import { logger } from 'multiplayer-framework/shared';
import { AiDecisionMaker, type AiAction } from './AiDecisionMaker';
import { getPropertyByAnyType } from '#lib/game/mechanics/propertyUtils.js';
import { formatCredits } from '#lib/utils/formatUtils.js';
import { formatPlayerNameForLog, formatPropertyNameForLog } from '#lib/utils/logMessageUtils.js';
import { processAutomaticLandingActions } from '#lib/game/utils/landingProcessing.js';
import { formatLandingMessage } from '#lib/game/utils/movementLogEvents.js';
import { stateForPersistence } from '#lib/game/actions/stateForPersistence.js';
import { broadcastGameSnapshot } from '#lib/server/websocket/gameBroadcast.js';
import type { ReduceGalactopolyResult } from '#lib/game/actions/reduce.js';

export class AiActionExecutor {
    /**
     * Persist game state and broadcast a snapshot (mid-turn checkpoint, no actionSeq increment).
     * When positions change due to movement, callers MUST pass presentation.movementReplays
     * so clients animate from the start square instead of jumping to the destination.
     */
    static async persistAndNotify(
        gameState: GalactopolyGameState,
        gameId: string,
        gameStorage: GameStorage,
        presentation?: ReduceGalactopolyResult
    ): Promise<void> {
        const game = await gameStorage.getGameStrong(gameId);
        if (!game) {
            return;
        }

        const expectedLastUpdateAt = game.lastUpdateAt;
        const stateData = gameState.toJSON();
        game.gameState = stateForPersistence(stateData);
        game.status = gameState.state.status;
        await gameStorage.saveGameStrong(game, expectedLastUpdateAt);

        try {
            // Broadcast live state (with positions) plus optional presentation for movement.
            // Do not broadcast the persistence-stripped copy alone when animating moves.
            await broadcastGameSnapshot(gameId, stateData, presentation);
        } catch (wsError) {
            logger.warn('WebSocket snapshot broadcast failed:', wsError);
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
        gameState.state.doublesCount = 0;
        actions.push({
            type: 'none',
            message: `${formatPlayerNameForLog(playerName, playerSlot)} lands on Go to Interstellar Prison and is sent to prison`
        });
        return { newPosition: prisonPosition, isDiagonal: true };
    }

    private static formatLandingMessage(
        gameState: GalactopolyGameState,
        playerName: string,
        playerSlot: number,
        newPosition: number,
        landingAction: LandingAction
    ): string | null {
        return formatLandingMessage(gameState, playerName, playerSlot, newPosition, landingAction);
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

        if (landingAction.type === 'lottery') {
            const processed = processAutomaticLandingActions(gameState, playerSlot, landingAction);
            if (processed?.playerEvent) {
                actions.push({
                    type: 'none',
                    message: processed.playerEvent.message
                });
            }
            return;
        }

        const landingMessage = this.formatLandingMessage(gameState, playerName, playerSlot, newPosition, landingAction);
        if (landingMessage) {
            actions.push({ type: 'land-on', message: landingMessage });
        }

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
                    message: `${formatPlayerNameForLog(winnerName, endResult.winnerSlot)} wins ${formatPropertyNameForLog(propertyName ?? 'property', propertyId)} at auction for <strong>${winningBid} credits</strong>`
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
                liquidationActions.push(
                    `sells a ${buildingType} on <strong>${propertyName}</strong> for ${formatCredits(result.amount)}`
                );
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
                liquidationActions.push(
                    `mortgages <strong>${propertyName}</strong> for ${formatCredits(result.amount)}`
                );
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
            return collectDetails ? { totalRaised, soldToBankNames, mortgagedNames } : totalRaised;
        }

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
            const totalRaised =
                typeof liquidationResult === 'number' ? liquidationResult : liquidationResult.totalRaised;
            const soldToBankNames = typeof liquidationResult === 'number' ? [] : liquidationResult.soldToBankNames;
            const mortgagedNames = typeof liquidationResult === 'number' ? [] : liquidationResult.mortgagedNames;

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
                const availableCredits = gameState.getPlayerCredits(playerSlot);
                const amountPaid = Math.max(0, availableCredits);

                if (amountPaid > 0) {
                    gameState.subtractCredits(playerSlot, amountPaid);
                    gameState.addCredits(decision.ownerSlot, amountPaid);
                }

                TurnManager.eliminatePlayer(gameState, playerSlot);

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

        if (decision.taxType === 'wealth-tax') {
            const result = TaxManager.payWealthTax(gameState, playerSlot);
            if (result.success) {
                const explanation = result.breakdown
                    ? ` ${TaxManager.formatWealthTaxExplanation(result.breakdown)}`
                    : '';
                actions.push({
                    ...decision,
                    taxAmount: result.amount,
                    message: `${formatPlayerNameForLog(playerName, playerSlot)} pays ${formatCredits(result.amount)} credits in Wealth Tax${explanation}`
                });
            } else {
                actions.push({
                    ...decision,
                    taxAmount: result.amount,
                    message: `${formatPlayerNameForLog(playerName, playerSlot)} cannot pay tax: ${result.error}`
                });
            }
            return;
        }

        const result = TaxManager.payLuxuryTax(gameState, playerSlot);
        if (result.success) {
            actions.push({
                ...decision,
                taxAmount: result.amount,
                message: `${formatPlayerNameForLog(playerName, playerSlot)} pays ${formatCredits(result.amount)} credits in Luxury Tax`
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
                break;
        }
    }
}
