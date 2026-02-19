/**
 * Composable for managing game actions (roll dice, end turn, jail actions, bankrupt)
 */
import { tick } from 'svelte';
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import type { LandingAction } from '$lib/game/mechanics/LandingHandler';
import { GameApiClient } from '$lib/client/gameController/GameApiClient';
import { processNewMovementReplays } from '$lib/client/stores/movementAnimationStore';
import { waitForPlayerAnimations } from '$lib/client/utils/gameStateUtils';
import { useAudio, SOUNDS } from '$lib/client/audio';
import { addEvent } from '$lib/client/stores/playerEventStore';
import { logger } from 'multiplayer-framework/shared';

export interface UseGameActionsCallbacks {
    onGameStateUpdate: (gameState: GalactopolyGameStateData) => void;
    onError: (error: string) => void;
    onLandingAction: (action: LandingAction, passedHyperwarp?: boolean) => Promise<void>;
    refreshIfOutOfDate: (err: unknown) => Promise<boolean>;
}

export interface UseGameActionsState {
    hasPendingAction: boolean;
    isProcessingEndTurn: boolean;
}

export interface UseGameActionsReturn {
    handleRollDice: () => Promise<void>;
    handleEndTurn: () => Promise<void>;
    handleJailAction: (action: 'pay' | 'use-card' | 'roll-doubles') => Promise<void>;
    handleBankrupt: () => Promise<void>;
    getPendingDiceResult: () => {
        gameState: GalactopolyGameStateData;
        landingAction?: LandingAction;
        passedHyperwarp?: boolean;
    } | null;
}

/**
 * Process movement replays and wait for Svelte to process the update
 */
async function processMovementReplays(gameState: GalactopolyGameStateData | undefined): Promise<void> {
    if (gameState?.recentMovementReplays && gameState.recentMovementReplays.length > 0) {
        processNewMovementReplays(gameState.recentMovementReplays);
        // Wait for Svelte to process the store update so reactive statements see it
        await tick();
    }
}

/**
 * Composable for managing game actions
 */
export function useGameActions(
    getGameId: () => string,
    getPlayerId: () => string,
    getPlayerSlotIndex: () => number,
    getGameState: () => GalactopolyGameStateData | null,
    state: UseGameActionsState,
    callbacks: UseGameActionsCallbacks
): UseGameActionsReturn {
    const { playSound } = useAudio();
    let pendingDiceResult: {
        gameState: GalactopolyGameStateData;
        landingAction?: LandingAction;
        passedHyperwarp?: boolean;
    } | null = null;
    let isRolling = false;

    const handleRollDice = async (): Promise<void> => {
        // Prevent concurrent roll attempts (e.g., double-clicks)
        if (isRolling) {
            return;
        }

        const gameState = getGameState();
        if (!gameState || state.hasPendingAction) {
            if (state.hasPendingAction) {
                logger.warn('Cannot roll dice: pending action not resolved');
            }
            return;
        }

        isRolling = true;
        try {
            callbacks.onError('');
            // Play dice roll sound
            await playSound(SOUNDS.DICE_ROLL);
            const apiClient = new GameApiClient(getGameId());
            const result = await apiClient.rollDice(getPlayerId());

            // Store result for after animation
            pendingDiceResult = result;

            // Process movement replays BEFORE updating game state
            // This ensures the animation state is set before the reactive statement runs
            await processMovementReplays(result.gameState);

            // Update game state immediately - dice roll happens instantly
            if (result.gameState) {
                callbacks.onGameStateUpdate(result.gameState);
            }

            // Wait for piece movement animation to complete
            await waitForPlayerAnimations(getPlayerSlotIndex(), 10000);

            // Handle landing action after animation completes
            if (result.landingAction) {
                await callbacks.onLandingAction(result.landingAction, result.passedHyperwarp);
            }

            pendingDiceResult = null;
        } catch (err) {
            // If this was caused by a stale read or version conflict, refresh and let the user retry.
            if (await callbacks.refreshIfOutOfDate(err)) {
                pendingDiceResult = null;
                isRolling = false;
                return;
            }
            callbacks.onError(err instanceof Error ? err.message : 'Failed to roll dice');
            pendingDiceResult = null;
        } finally {
            isRolling = false;
        }
    };

    const handleEndTurn = async (): Promise<void> => {
        const gameState = getGameState();
        if (!gameState || state.hasPendingAction || state.isProcessingEndTurn) return;
        try {
            state.isProcessingEndTurn = true;
            callbacks.onError('');
            const apiClient = new GameApiClient(getGameId());
            const result = await apiClient.endTurn(getPlayerId());

            // Process movement replays before updating game state
            // This ensures animations start before the game state updates
            await processMovementReplays(result.gameState);

            // Update game state - animation store will control visual position during animation
            if (result.gameState) {
                callbacks.onGameStateUpdate(result.gameState);
            }
        } catch (err) {
            if (await callbacks.refreshIfOutOfDate(err)) return;
            callbacks.onError(err instanceof Error ? err.message : 'Failed to end turn');
        } finally {
            state.isProcessingEndTurn = false;
        }
    };

    const handleJailAction = async (action: 'pay' | 'use-card' | 'roll-doubles'): Promise<void> => {
        const gameState = getGameState();
        if (!gameState || state.hasPendingAction) return;
        try {
            callbacks.onError('');
            const apiClient = new GameApiClient(getGameId());
            const result = await apiClient.jailAction(getPlayerId(), action);

            // Process movement replays BEFORE updating game state
            // This ensures the animation state is set before the reactive statement runs
            await processMovementReplays(result.gameState);

            // Update game state
            if (result.gameState) {
                if (result.playerEvent) {
                    // Handle both single event and array of events
                    if (Array.isArray(result.playerEvent)) {
                        for (const event of result.playerEvent) {
                            addEvent(event);
                        }
                    } else {
                        addEvent(result.playerEvent);
                    }
                }
                callbacks.onGameStateUpdate(result.gameState);
            }

            // Wait for piece movement animation to complete (if movement occurred)
            if (result.landingAction) {
                await waitForPlayerAnimations(getPlayerSlotIndex(), 10000);

                // Handle landing action after animation completes
                await callbacks.onLandingAction(result.landingAction, result.passedHyperwarp);
            }
        } catch (err) {
            if (await callbacks.refreshIfOutOfDate(err)) return;
            callbacks.onError(err instanceof Error ? err.message : 'Failed to execute jail action');
        }
    };

    const handleBankrupt = async (): Promise<void> => {
        const gameState = getGameState();
        if (!gameState) return;
        try {
            callbacks.onError('');
            const apiClient = new GameApiClient(getGameId());
            const result = await apiClient.bankrupt(getPlayerId());

            // Update game state
            if (result.gameState) {
                callbacks.onGameStateUpdate(result.gameState);
            }
        } catch (err) {
            callbacks.onError(err instanceof Error ? err.message : 'Failed to declare bankruptcy');
        }
    };

    return {
        handleRollDice,
        handleEndTurn,
        handleJailAction,
        handleBankrupt,
        getPendingDiceResult: () => pendingDiceResult
    };
}
