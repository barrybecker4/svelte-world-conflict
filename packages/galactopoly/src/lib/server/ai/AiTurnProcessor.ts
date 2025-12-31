/**
 * AI Turn Processor
 * Handles complete AI player turns
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { DiceRoller } from '$lib/game/mechanics/DiceRoller';
import { LandingHandler } from '$lib/game/mechanics/LandingHandler';
import { PropertyManager } from '$lib/game/mechanics/PropertyManager';
import { CardManager } from '$lib/game/mechanics/CardManager';
import { TaxManager } from '$lib/game/mechanics/TaxManager';
import { AiDecisionMaker, type AiAction } from './AiDecisionMaker';
import { AiJailHandler } from './AiJailHandler';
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
    private static async persistAndNotify(
        gameState: GalactopolyGameState,
        gameId: string,
        gameStorage: GameStorage
    ): Promise<void> {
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
    }

    /**
     * Create and store a movement replay in the game state
     */
    private static createAndStoreMovementReplay(
        gameState: GalactopolyGameState,
        gameId: string,
        playerSlot: number,
        rollStartPosition: number,
        newPosition: number,
        roll: { die1: number; die2: number; total: number },
        isDiagonal: boolean
    ): void {
        const movementReplay: MovementReplay = {
            id: `movement-${gameId}-${Date.now()}-${playerSlot}-${Math.random()}`,
            playerSlotIndex: playerSlot,
            fromPosition: rollStartPosition,
            toPosition: newPosition,
            spaces: isDiagonal ? 0 : roll.total,
            diceRoll: {
                die1: roll.die1,
                die2: roll.die2,
                total: roll.total
            },
            isDiagonal,
            timestamp: Date.now()
        };

        if (!gameState.state.recentMovementReplays) {
            gameState.state.recentMovementReplays = [];
        }
        gameState.state.recentMovementReplays.push(movementReplay);
        if (gameState.state.recentMovementReplays.length > 10) {
            gameState.state.recentMovementReplays.shift();
        }
    }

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

        // Handle jail turn if player is in jail
        const jailResult = await AiJailHandler.processJailTurn(
            gameState,
            playerSlot,
            player.name,
            gameId,
            gameStorage,
            actions
        );
        gameState = jailResult.gameState;

        // If turn ended (still in jail or escaped and turn completed), return early
        if (jailResult.turnEnded) {
            return {
                success: true,
                actions,
                gameState
            };
        }
        // If still in jail but turn didn't end (shouldn't happen, but handle gracefully)
        if (jailResult.stillInJail) {
            return {
                success: true,
                actions,
                gameState
            };
        }
        // If we got out via card/fine, proceed with a normal turn below.

        const initialPosition = gameState.getPlayerPosition(playerSlot);
        let currentPosition = initialPosition;
        let turnEnded = false;
        let rollCount = 0;
        const MAX_ROLLS_PER_TURN = 10; // Safety limit to prevent infinite loops

        // Loop to handle multiple rolls on doubles
        while (!turnEnded && rollCount < MAX_ROLLS_PER_TURN) {
            rollCount++;
            
            // Roll dice
            const roll = DiceRoller.roll(gameState);
            gameState.state.lastDiceRoll = roll;

            actions.push({
                type: 'none',
                message: `${player.name} rolls ${roll.die1} and ${roll.die2} (total: ${roll.total})`
            });

            const rollStartPosition = currentPosition;
            let newPosition = rollStartPosition;
            let isDiagonal = false;
            let passedHyperwarp = false;

            // Check for triple doubles (go to jail)
            // Note: checkTripleDoubles increments doublesCount before checking
            const isTripleDoubles = DiceRoller.checkTripleDoubles(gameState, roll.isDoubles);
            if (isTripleDoubles) {
                gameState.putPlayerInJail(playerSlot);
                gameState.state.doublesCount = 0;
                newPosition = 0;
                gameState.setPlayerPosition(playerSlot, newPosition);
                isDiagonal = true; // Diagonal move to prison
                gameState.state.hasRolled = true; // Turn ends after 3 doubles
                turnEnded = true;
                actions.push({
                    type: 'none',
                    message: `${player.name} rolled three doubles and goes to Interstellar Prison`
                });
            } else {
                // Check if player will pass Hyperwarp
                if (wouldPassHyperwarp(rollStartPosition, roll.total)) {
                    passedHyperwarp = true;
                    actions.push({
                        type: 'none',
                        message: `${player.name} passes Hyperwarp and collects ${gameState.state.settings.hyperwarpPassingAmount} credits`
                    });
                }

                // Move player
                newPosition = gameState.movePlayer(playerSlot, roll.total);
                currentPosition = newPosition;

                // Handle "go to prison" space
                const space = gameState.getBoardSpaceAtPosition(newPosition);
                if (space?.type === 'go-to-prison') {
                    gameState.putPlayerInJail(playerSlot);
                    const prisonPosition = 0;
                    gameState.setPlayerPosition(playerSlot, prisonPosition);
                    isDiagonal = true; // Diagonal move to prison
                    newPosition = prisonPosition;
                    currentPosition = prisonPosition;
                    gameState.state.hasRolled = true; // Turn ends immediately when going to jail
                    gameState.state.doublesCount = 0; // Reset doubles count so turn can end
                    turnEnded = true;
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

                    // Check if we should continue rolling
                    // After checkTripleDoubles, doublesCount has been incremented if it was doubles
                    // So if doublesCount is now 1 or 2, we can continue (it will become 2 or 3 on next roll)
                    // If doublesCount is 3, we already handled triple doubles above
                    if (roll.isDoubles && gameState.state.doublesCount < 3) {
                        // Can roll again - don't set hasRolled, continue loop
                        actions.push({
                            type: 'none',
                            message: `${player.name} rolled doubles and gets another roll!`
                        });
                    } else {
                        // No doubles or already at 3 doubles - turn ends
                        gameState.state.hasRolled = true;
                        turnEnded = true;
                    }
                }
            }

            // Create movement replay for this roll
            this.createAndStoreMovementReplay(
                gameState,
                gameId,
                playerSlot,
                rollStartPosition,
                newPosition,
                roll,
                isDiagonal
            );
        }

        // Safety check: ensure turn is marked as complete
        // This handles edge cases where the loop might exit without setting hasRolled
        if (!gameState.state.hasRolled) {
            logger.warn(`AI turn completed but hasRolled was not set for player ${playerSlot}, setting it now`);
            gameState.state.hasRolled = true;
        }

        // Safety check: if we hit the roll limit, log a warning
        if (rollCount >= MAX_ROLLS_PER_TURN) {
            logger.warn(`AI turn hit maximum roll limit (${MAX_ROLLS_PER_TURN}) for player ${playerSlot}`);
        }

        await this.persistAndNotify(gameState, gameId, gameStorage);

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

