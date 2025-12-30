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
import { GALACTOPOLY_CONSTANTS } from '$lib/game/constants/gameConstants';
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
            actions.push({
                type: 'none',
                message: `${player.name} is in Interstellar Prison`
            });

            const jailTurns = gameState.getJailStatus(playerSlot)?.turns ?? 0;
            const hasJailCard = gameState.getGetOutOfJailCards(playerSlot) > 0;
            const canAffordFine = gameState.canAfford(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE);

            // Prefer using a card if available (fast path)
            if (hasJailCard) {
                const used = gameState.useGetOutOfJailCard(playerSlot);
                if (used) {
                    gameState.releaseFromJail(playerSlot);
                    actions.push({
                        type: 'none',
                        message: `${player.name} uses a Get Out of Jail Free card`
                    });
                }
            } else if (canAffordFine && jailTurns >= (GALACTOPOLY_CONSTANTS.MAX_JAIL_TURNS - 1)) {
                // On the last allowed jail turn, pay if possible so the AI doesn't deadlock the game.
                gameState.subtractCredits(playerSlot, GALACTOPOLY_CONSTANTS.JAIL_FINE);
                gameState.releaseFromJail(playerSlot);
                actions.push({
                    type: 'none',
                    message: `${player.name} pays ${GALACTOPOLY_CONSTANTS.JAIL_FINE} credits to get out of prison`
                });
            }

            // If still in jail, attempt to roll doubles; if not doubles, the turn ends.
            if (gameState.isPlayerInJail(playerSlot)) {
                const roll = DiceRoller.roll(gameState);
                gameState.state.lastDiceRoll = roll;

                actions.push({
                    type: 'none',
                    message: `${player.name} tries to roll doubles to escape: ${roll.die1} and ${roll.die2} (total: ${roll.total})`
                });

                if (!roll.isDoubles) {
                    gameState.incrementJailTurns(playerSlot);
                    gameState.state.doublesCount = 0;
                    gameState.state.hasRolled = true; // Turn consumed by jail attempt

                    actions.push({
                        type: 'none',
                        message: `${player.name} doesn't roll doubles and remains in prison`
                    });

                    await this.persistAndNotify(gameState, gameId, gameStorage);

                    return {
                        success: true,
                        actions,
                        gameState
                    };
                }

                // Rolled doubles: release and move using this roll, then end turn.
                gameState.releaseFromJail(playerSlot);
                gameState.state.doublesCount = 0;

                actions.push({
                    type: 'none',
                    message: `${player.name} rolls doubles and escapes prison!`
                });

                const rollStartPosition = gameState.getPlayerPosition(playerSlot);
                let newPosition = rollStartPosition;
                let isDiagonal = false;
                let passedHyperwarp = false;

                if (wouldPassHyperwarp(rollStartPosition, roll.total)) {
                    passedHyperwarp = true;
                    actions.push({
                        type: 'none',
                        message: `${player.name} passes Hyperwarp and collects ${gameState.state.settings.hyperwarpPassingAmount} credits`
                    });
                }

                newPosition = gameState.movePlayer(playerSlot, roll.total);

                // Handle "go to prison" space
                const space = gameState.getBoardSpaceAtPosition(newPosition);
                if (space?.type === 'go-to-prison') {
                    gameState.putPlayerInJail(playerSlot);
                    const prisonPosition = 0;
                    gameState.setPlayerPosition(playerSlot, prisonPosition);
                    isDiagonal = true;
                    newPosition = prisonPosition;
                    actions.push({
                        type: 'none',
                        message: `${player.name} lands on Go to Interstellar Prison and is sent to prison`
                    });
                } else {
                    const landingAction = LandingHandler.handleLanding(gameState, playerSlot, newPosition, roll.total);
                    landingAction.passedHyperwarp = passedHyperwarp;
                    const decision = AiDecisionMaker.makeDecision(gameState, playerSlot, landingAction);
                    await this.executeDecision(gameState, playerSlot, decision, actions, player.name);
                }

                // Create movement replay for this roll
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

                gameState.state.hasRolled = true;

                await this.persistAndNotify(gameState, gameId, gameStorage);

                return {
                    success: true,
                    actions,
                    gameState
                };
            }
            // If we got out via card/fine, proceed with a normal turn below.
        }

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
            const movementReplay: MovementReplay = {
                id: `movement-${gameId}-${Date.now()}-${playerSlot}-${Math.random()}`,
                playerSlotIndex: playerSlot,
                fromPosition: rollStartPosition,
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

