/**
 * AI Turn Processor
 * Handles complete AI player turns
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { DiceRoller } from '$lib/game/mechanics/DiceRoller';
import { LandingHandler } from '$lib/game/mechanics/LandingHandler';
import { AiDecisionMaker, type AiAction } from './AiDecisionMaker';
import { AiJailHandler } from './AiJailHandler';
import { AiActionExecutor } from './AiActionExecutor';
import { GameStorage } from '$lib/server/storage/GameStorage';
import { wouldPassHyperwarp } from '$lib/game/constants/movementOrder';
import { logger } from 'multiplayer-framework/shared';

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
            let goToPrisonPosition: number | null = null; // Store the "go to prison" space position when landing on it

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
                    // Store the "go to prison" position before we move to prison
                    goToPrisonPosition = newPosition; // Position 30 (go to prison space)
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
                    await AiActionExecutor.executeDecision(gameState, playerSlot, decision, actions, player.name);

                    // Check if player was sent to jail by a card action
                    // If so, turn ends immediately regardless of doubles
                    if (gameState.isPlayerInJail(playerSlot)) {
                        gameState.state.hasRolled = true;
                        gameState.state.doublesCount = 0; // Reset doubles count so turn can end
                        turnEnded = true;
                        actions.push({
                            type: 'none',
                            message: `${player.name} was sent to Interstellar Prison and the turn ends`
                        });
                    } else {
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
            }

            // Create movement replay(s) for this roll
            // When landing on "go to prison", create two replays:
            // 1. Stepwise movement from starting position to "go to prison" space (position 30)
            // 2. Diagonal movement from "go to prison" to prison (position 0)
            if (isDiagonal && goToPrisonPosition !== null) {
                // First replay: Stepwise movement to "go to prison" space
                AiActionExecutor.createAndStoreMovementReplay(
                    gameState,
                    gameId,
                    playerSlot,
                    rollStartPosition,
                    goToPrisonPosition,
                    roll,
                    false // Not diagonal
                );
                
                // Second replay: Diagonal movement from "go to prison" to prison
                // Use a slightly later timestamp to ensure proper ordering
                const baseTimestamp = Date.now();
                AiActionExecutor.createAndStoreMovementReplay(
                    gameState,
                    gameId,
                    playerSlot,
                    goToPrisonPosition,
                    0, // Prison
                    roll,
                    true, // Diagonal
                    baseTimestamp + 1 // Slightly later timestamp
                );
            } else {
                // Normal movement replay
                AiActionExecutor.createAndStoreMovementReplay(
                    gameState,
                    gameId,
                    playerSlot,
                    rollStartPosition,
                    newPosition,
                    roll,
                    isDiagonal
                );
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

        await AiActionExecutor.persistAndNotify(gameState, gameId, gameStorage);

        return {
            success: true,
            actions,
            gameState
        };
    }

}

