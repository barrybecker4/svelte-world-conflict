/**
 * AI Turn Processing Utilities
 * Shared utilities for processing AI turns across different endpoints
 */
import type { GalactopolyGameState } from '$lib/game/state/GalactopolyGameState';
import { TurnManager } from '$lib/game/mechanics/TurnManager';
import { AiTurnProcessor } from './AiTurnProcessor';
import { WebSocketNotifications } from '../websocket/WebSocketNotifier';
import { logger } from 'multiplayer-framework/shared';
import type { MovementReplay } from '$lib/game/entities/gameTypes';
import type { GameStorage } from '../storage/GameStorage';
import { createPlayerEvent } from '../api-utils';

/**
 * Animation duration constants matching the client-side animation timings
 * These must match the values in movementAnimationStore.ts
 */
export const ANIMATION_CONSTANTS = {
    DICE_ROLL_DURATION_MS: 1000, // Dice rolling animation duration
    STEP_DURATION_MS: 300, // Per-space movement duration for stepwise movement
    DIAGONAL_DURATION_MS: 1500, // Diagonal movement duration (go to prison: 1300ms + 200ms)
    CLEANUP_DELAY_MS: 500, // Cleanup delay after animation completes
    MINIMUM_TURN_DELAY_MS: 1500, // Minimum delay to ensure smooth transitions
    ANIMATION_BUFFER_MS: 500, // Safety buffer to account for network/rendering delays
    INTER_AI_BUFFER_MS: 800 // Extra buffer between consecutive AI turns so client receives and starts animation before next AI is sent
} as const;

/**
 * Calculate the expected animation duration for a single movement replay
 * This matches the client-side animation timing in movementAnimationStore.ts
 */
export function calculateReplayDuration(replay: MovementReplay): number {
    let duration = 0;

    // Phase 1: Dice rolling animation (if present)
    if (replay.diceRoll) {
        duration += ANIMATION_CONSTANTS.DICE_ROLL_DURATION_MS;
    }

    // Phase 2: Piece movement animation
    if (replay.isDiagonal) {
        duration += ANIMATION_CONSTANTS.DIAGONAL_DURATION_MS;
    } else {
        // Stepwise movement: 300ms per space
        duration += replay.spaces * ANIMATION_CONSTANTS.STEP_DURATION_MS;
    }

    // Phase 3: Cleanup delay after animation
    duration += ANIMATION_CONSTANTS.CLEANUP_DELAY_MS;

    return duration;
}

/**
 * Calculate the expected total animation duration for all movement replays in a turn
 * This is proportional to the actual movement distance and number of rolls
 */
export function calculateExpectedAnimationDuration(replays: MovementReplay[]): number {
    if (replays.length === 0) {
        return ANIMATION_CONSTANTS.MINIMUM_TURN_DELAY_MS;
    }

    let totalDuration = 0;
    for (const replay of replays) {
        totalDuration += calculateReplayDuration(replay);
    }

    // Add buffer for network delays and rendering
    totalDuration += ANIMATION_CONSTANTS.ANIMATION_BUFFER_MS;

    // Ensure minimum delay for smooth transitions
    return Math.max(totalDuration, ANIMATION_CONSTANTS.MINIMUM_TURN_DELAY_MS);
}

/**
 * Processes AI turns sequentially
 * @param gameState - Current game state
 * @param gameId - Game ID
 * @param gameStorage - Game storage instance
 * @param logPrefix - Optional prefix for log messages (e.g., '[end-turn]' or '[bankrupt]')
 * @returns Updated game state and AI actions
 */
export async function processAiTurns(
    gameState: GalactopolyGameState,
    gameId: string,
    gameStorage: GameStorage,
    logPrefix: string = '[ai-turns]'
): Promise<{ gameState: GalactopolyGameState; aiActions: any[] }> {
    const aiActions: any[] = [];
    let maxAiTurns = 10; // Prevent infinite loops
    let turnCount = 0;
    let currentGameState = gameState;

    // Don't process AI turns if game is already completed
    if (currentGameState.state.status === 'COMPLETED') {
        return { gameState: currentGameState, aiActions };
    }

    while (turnCount < maxAiTurns) {
        // Check if game ended during processing
        if (currentGameState.state.status === 'COMPLETED') {
            break;
        }

        const currentPlayer = currentGameState.getCurrentPlayer();
        if (!currentPlayer || !currentPlayer.isAI) {
            break; // Next player is human, stop processing
        }

        // Track timestamp before processing to identify replays created during this turn
        const turnStartTimestamp = Date.now() - 100; // Small buffer to account for any timing differences

        // Process AI turn
        const aiResult = await AiTurnProcessor.processAiTurn(
            currentGameState,
            currentPlayer.slotIndex,
            gameId,
            gameStorage
        );

        if (aiResult.success) {
            // Use the gameState from the AI turn processor result to ensure we have the latest state
            // The AI turn processor may have updated the state during its execution
            currentGameState = aiResult.gameState;

            // Collect AI actions for response
            aiActions.push(...aiResult.actions);

            // Check if any player was eliminated during this turn and create player events
            // Note: We need to check before the player is eliminated, so we check the previous state
            const playerEvents: ReturnType<typeof createPlayerEvent>[] = [];
            for (const action of aiResult.actions) {
                if (action.type === 'bankrupt' && action.message) {
                    // Player may have been eliminated, so try to get from current state first,
                    // but if not found, use the player info from before elimination
                    let player = currentGameState.getPlayerBySlot(currentPlayer.slotIndex);
                    if (!player) {
                        // Player was eliminated, try to find in eliminated players
                        // For now, use the currentPlayer we have from before the turn
                        player = currentPlayer;
                    }
                    if (player) {
                        const bankruptcyEvent = createPlayerEvent(
                            currentPlayer.slotIndex,
                            player.name,
                            player.token,
                            'bankrupt',
                            action.message
                        );
                        playerEvents.push(bankruptcyEvent);
                    }
                } else if (action.type === 'none' && action.message && /prison|Prison/.test(action.message)) {
                    // Prison-related messages (sent to prison, tries to get out, successfully got out) for log panel
                    const player = currentGameState.getPlayerBySlot(currentPlayer.slotIndex) ?? currentPlayer;
                    playerEvents.push(
                        createPlayerEvent(
                            currentPlayer.slotIndex,
                            player.name,
                            player.token,
                            'jail-action',
                            action.message
                        )
                    );
                }
            }

            // Broadcast update with AI actions BEFORE advancing turn
            // This ensures the client shows the AI as current player during their turn
            try {
                if (playerEvents.length > 0) {
                    // Send both AI actions and player events for bankruptcies
                    await WebSocketNotifications.notifyGameUpdate(
                        gameId,
                        currentGameState.toJSON(),
                        'ai-action',
                        playerEvents
                    );
                    // Also send AI actions separately for other actions
                    const nonBankruptActions = aiResult.actions.filter(a => a.type !== 'bankrupt');
                    if (nonBankruptActions.length > 0) {
                        await WebSocketNotifications.notifyAiAction(
                            gameId,
                            currentGameState.toJSON(),
                            nonBankruptActions
                        );
                    }
                } else {
                    await WebSocketNotifications.notifyAiAction(gameId, currentGameState.toJSON(), aiResult.actions);
                }
            } catch (wsError) {
                logger.warn('WebSocket notification failed:', wsError);
            }

            // Verify the AI turn is complete before advancing
            if (!currentGameState.state.hasRolled) {
                logger.warn(
                    `AI turn completed but hasRolled is false for player ${currentPlayer.slotIndex}, setting it now`
                );
                currentGameState.state.hasRolled = true;
            }

            // Calculate expected animation duration based on movement replays created during this turn
            // Filter replays by current player and timestamp to only count replays from this turn
            const allReplays = currentGameState.state.recentMovementReplays || [];
            const currentPlayerReplays = allReplays.filter(
                replay => replay.playerSlotIndex === currentPlayer.slotIndex && replay.timestamp >= turnStartTimestamp
            );

            // Calculate precise animation duration proportional to movement distance
            const animationDelay = calculateExpectedAnimationDuration(currentPlayerReplays);

            logger.debug(
                `${logPrefix} AI player ${currentPlayer.slotIndex} has ${currentPlayerReplays.length} movement replays, calculated animation delay: ${animationDelay}ms`
            );

            // Advance turn after AI completes (and after notifying)
            TurnManager.advanceTurn(currentGameState);

            // Save updated state (strongly consistent)
            const updatedGame = await gameStorage.getGameStrong(gameId);
            if (updatedGame) {
                const expectedLastUpdateAt = updatedGame.lastUpdateAt;
                updatedGame.gameState = currentGameState.toJSON();
                await gameStorage.saveGameStrong(updatedGame, expectedLastUpdateAt);
            }

            turnCount++;

            // Check if next player is AI before adding delay
            const nextPlayer = currentGameState.getCurrentPlayer();
            if (nextPlayer?.isAI && turnCount < maxAiTurns) {
                // Wait for animations to complete before processing next AI player
                // This ensures the previous AI's animations (including doubles rolls) finish first.
                // Add INTER_AI_BUFFER_MS so the client has time to receive the update and start playback
                // before we send the next AI's state (avoids both tokens moving at once).
                const delayMs = animationDelay + ANIMATION_CONSTANTS.INTER_AI_BUFFER_MS;
                await new Promise(resolve => setTimeout(resolve, delayMs));
            }
        } else {
            logger.error(`AI turn failed: ${aiResult.error}`);
            break;
        }
    }

    return { gameState: currentGameState, aiActions };
}
