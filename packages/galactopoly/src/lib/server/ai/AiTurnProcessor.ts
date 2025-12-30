/**
 * AI Turn Processor
 * Handles complete AI player turns
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { DiceRoller } from '$lib/game/mechanics/DiceRoller';
import { LandingHandler } from '$lib/game/mechanics/LandingHandler';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import { CardManager } from '$lib/game/mechanics/CardManager';
import { RentCalculator } from '$lib/game/mechanics/RentCalculator';
import { TaxManager } from '$lib/game/mechanics/TaxManager';
import { AiDecisionMaker, type AiAction } from './AiDecisionMaker';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { WebSocketNotifications } from '$lib/server/websocket/WebSocketNotifier';
import { wouldPassHyperwarp } from '$lib/game/constants/movementOrder';
import { logger } from 'multiplayer-framework/shared';
import type { MovementReplay } from '$lib/game/entities/gameTypes';

export interface AiTurnResult {
    success: boolean;
    actions: AiAction[];
    gameState: GalactopolyGameState;
    error?: string;
}

export class AiTurnProcessor {
    /**
     * Process a complete AI turn
     */
    static async processAiTurn(
        gameState: GalactopolyGameState,
        playerSlot: number,
        gameId: string,
        gameStorage: GameStorage
    ): Promise<AiTurnResult> {
        const actions: AiAction[] = [];
        const player = gameState.getPlayerBySlot(playerSlot);

        if (!player) {
            return {
                success: false,
                actions: [],
                gameState,
                error: 'Player not found'
            };
        }

        // Check if player is in jail
        if (gameState.isPlayerInJail(playerSlot)) {
            // TODO: Handle jail actions for AI
            return {
                success: false,
                actions: [],
                gameState,
                error: 'AI in jail - not implemented'
            };
        }

        // Roll dice
        const roll = DiceRoller.roll(gameState);
        gameState.state.lastDiceRoll = roll;
        gameState.state.hasRolled = true;

        actions.push({
            type: 'none',
            message: `${player.name} rolls ${roll.die1} and ${roll.die2} (total: ${roll.total})`
        });

        const oldPosition = gameState.getPlayerPosition(playerSlot);
        let newPosition = oldPosition;
        let isDiagonal = false;

        // Check for triple doubles (go to jail)
        if (DiceRoller.checkTripleDoubles(gameState, roll.isDoubles)) {
            gameState.putPlayerInJail(playerSlot);
            gameState.state.doublesCount = 0;
            newPosition = 0;
            gameState.setPlayerPosition(playerSlot, newPosition);
            isDiagonal = true; // Diagonal move to prison
            actions.push({
                type: 'none',
                message: `${player.name} rolled three doubles and goes to Interstellar Prison`
            });
        } else {
            // Check if passed Hyperwarp
            let passedHyperwarp = false;
            if (wouldPassHyperwarp(oldPosition, roll.total)) {
                passedHyperwarp = true;
                actions.push({
                    type: 'none',
                    message: `${player.name} passes Hyperwarp and collects ${gameState.state.settings.hyperwarpPassingAmount} credits`
                });
            }

            // Move player
            newPosition = gameState.movePlayer(playerSlot, roll.total);

            // Handle "go to prison" space
            const space = gameState.getBoardSpaceAtPosition(newPosition);
            if (space?.type === 'go-to-prison') {
                gameState.putPlayerInJail(playerSlot);
                const prisonPosition = 0;
                gameState.setPlayerPosition(playerSlot, prisonPosition);
                isDiagonal = true; // Diagonal move to prison
                newPosition = prisonPosition;
                actions.push({
                    type: 'none',
                    message: `${player.name} lands on Go to Interstellar Prison and is sent to prison`
                });
            } else {
                // Handle landing on space
                const landingAction = LandingHandler.handleLanding(gameState, playerSlot, newPosition, roll.total);
                landingAction.passedHyperwarp = passedHyperwarp;

                // Make decision based on landing action
                const decision = AiDecisionMaker.makeDecision(gameState, playerSlot, landingAction);

                // Execute decision
                await this.executeDecision(gameState, playerSlot, decision, actions, player.name);
            }
        }

        // Create movement replay
        const movementReplay: MovementReplay = {
            id: `movement-${gameId}-${Date.now()}-${playerSlot}`,
            playerSlotIndex: playerSlot,
            fromPosition: oldPosition,
            toPosition: newPosition,
            spaces: isDiagonal ? 0 : roll.total, // For diagonal moves, spaces is 0
            diceRoll: {
                die1: roll.die1,
                die2: roll.die2,
                total: roll.total
            },
            isDiagonal,
            timestamp: Date.now()
        };

        // Add to recent movement replays (limit to last 10)
        if (!gameState.state.recentMovementReplays) {
            gameState.state.recentMovementReplays = [];
        }
        gameState.state.recentMovementReplays.push(movementReplay);
        if (gameState.state.recentMovementReplays.length > 10) {
            gameState.state.recentMovementReplays.shift();
        }

        // Save game state
        const game = await gameStorage.getGame(gameId);
        if (game) {
            game.gameState = gameState.toJSON();
            game.lastUpdateAt = Date.now();
            await gameStorage.saveGame(game);
        }

        // Broadcast update
        try {
            await WebSocketNotifications.notifyGameUpdate(gameId, gameState.toJSON());
        } catch (wsError) {
            logger.warn('WebSocket notification failed:', wsError);
        }

        return {
            success: true,
            actions,
            gameState
        };
    }

    /**
     * Execute an AI decision
     */
    private static async executeDecision(
        gameState: GalactopolyGameState,
        playerSlot: number,
        decision: AiAction,
        actions: AiAction[],
        playerName: string
    ): Promise<void> {
        switch (decision.type) {
            case 'buy-property':
                if (decision.propertyId) {
                    const result = PropertyManager.buyProperty(gameState, playerSlot, decision.propertyId);
                    if (result.success) {
                        actions.push(decision);
                    } else {
                        actions.push({
                            type: 'decline-property',
                            propertyId: decision.propertyId,
                            propertyName: decision.propertyName,
                            message: `${playerName} cannot buy ${decision.propertyName}: ${result.error}`
                        });
                    }
                }
                break;

            case 'pay-rent':
                if (decision.propertyId && decision.rent !== undefined && decision.ownerSlot !== undefined) {
                    // Check if can afford
                    if (gameState.canAfford(playerSlot, decision.rent)) {
                        gameState.subtractCredits(playerSlot, decision.rent);
                        gameState.addCredits(decision.ownerSlot, decision.rent);
                        actions.push(decision);
                    } else {
                        // TODO: Handle bankruptcy
                        actions.push({
                            type: 'pay-rent',
                            propertyId: decision.propertyId,
                            rent: decision.rent,
                            ownerSlot: decision.ownerSlot,
                            message: `${playerName} cannot afford rent of ${decision.rent} credits`
                        });
                    }
                }
                break;

            case 'draw-card':
                if (decision.cardType) {
                    const card = decision.cardType === 'random-events'
                        ? CardManager.drawChanceCard(gameState)
                        : CardManager.drawSocialAdminCard(gameState);

                    const result = CardManager.executeCardAction(gameState, playerSlot, card);
                    if (result.success) {
                        actions.push({
                            type: 'draw-card',
                            cardType: decision.cardType,
                            message: `${playerName} draws ${card.title}: ${card.description}`
                        });
                    }
                }
                break;

            case 'decline-property':
                actions.push(decision);
                break;

            case 'pay-tax':
                if (decision.taxType) {
                    let result;
                    if (decision.taxType === 'wealth-tax') {
                        result = TaxManager.payWealthTax(gameState, playerSlot);
                    } else {
                        result = TaxManager.payLuxuryTax(gameState, playerSlot);
                    }
                    
                    if (result.success) {
                        const taxName = decision.taxType === 'wealth-tax' ? 'Wealth Tax' : 'Luxury Tax';
                        actions.push({
                            ...decision,
                            taxAmount: result.amount,
                            message: `${playerName} pays ${result.amount} credits in ${taxName}`
                        });
                    } else {
                        actions.push({
                            ...decision,
                            taxAmount: result.amount,
                            message: `${playerName} cannot pay tax: ${result.error}`
                        });
                    }
                }
                break;

            default:
                // No action needed
                break;
        }
    }
}

