/**
 * Composable for managing game WebSocket connection
 */
import { WebSocketClient } from 'multiplayer-framework/client';
import { logger } from 'multiplayer-framework/shared';
import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
import type { AiAction } from '$lib/server/ai/AiDecisionMaker';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { processNewMovementReplays } from '$lib/client/stores/movementAnimationStore';
import { normalizeGameState } from '$lib/client/gameController/GameApiClient';
import { waitForPlayerAnimations } from '$lib/client/utils/gameStateUtils';

export interface UseGameWebSocketState {
    currentAiBanner: AiAction | null;
    aiActionQueue: AiAction[];
    currentAiPlayerSlot: number | null;
    aiBannerKey: number; // Counter to force component recreation
}

export interface UseGameWebSocketCallbacks {
    onGameStateUpdate: (gameState: GalactopolyGameStateData) => void;
}

export interface UseGameWebSocketReturn {
    wsClient: WebSocketClient<GalactopolyGameStateData> | null;
    setupWebSocket: () => Promise<void>;
    disconnect: () => void;
    showNextAiBanner: () => void;
    handleAiBannerDismiss: () => void;
}

/**
 * Filter out dice roll messages from AI actions
 */
function filterAiActions(actions: AiAction[]): AiAction[] {
    return actions.filter((action: AiAction) => {
        if (action.type === 'none' && action.message) {
            const lowerMessage = action.message.toLowerCase();
            return !(lowerMessage.includes('rolls') && lowerMessage.includes('and'));
        }
        return true;
    });
}

/**
 * Create WebSocket client
 */
function createWebSocketClient(playerId: string): WebSocketClient<GalactopolyGameStateData> {
    return new WebSocketClient<GalactopolyGameStateData>(WEBSOCKET_CONFIG, playerId);
}

/**
 * Create AI banner queue manager
 */
function createAiBannerQueue(
    state: UseGameWebSocketState,
    onShowNextBanner: () => void
) {
    let aiBannerWork: Promise<void> = Promise.resolve();

    const enqueueAiBanners = (updatedState: GalactopolyGameStateData, rawMessage?: any) => {
        if (!rawMessage?.aiActions || !Array.isArray(rawMessage.aiActions)) return;

        const actions = rawMessage.aiActions as AiAction[];
        const filteredActions = filterAiActions(actions);

        if (filteredActions.length === 0) return;

        // Track the AI player slot for this batch of actions
        const aiPlayerSlot = updatedState.currentPlayerSlot;

        aiBannerWork = aiBannerWork
            .then(async () => {
                // Wait for movement animation to complete before showing banners
                await waitForPlayerAnimations(updatedState.currentPlayerSlot, 10000);

                filteredActions.forEach((action: AiAction) => {
                    state.aiActionQueue.push(action);
                });

                // Set the AI player slot if this is the first banner in the queue
                if (state.currentAiPlayerSlot === null) {
                    state.currentAiPlayerSlot = aiPlayerSlot;
                }

                if (!state.currentAiBanner) {
                    onShowNextBanner();
                }
            })
            .catch(err => {
                logger.warn('[useGameWebSocket] Failed processing AI banner queue:', err);
            });
    };

    return { enqueueAiBanners };
}

/**
 * Setup WebSocket handlers
 */
function setupWebSocketHandlers(
    wsClient: WebSocketClient<GalactopolyGameStateData>,
    state: UseGameWebSocketState,
    callbacks: UseGameWebSocketCallbacks,
    enqueueAiBanners: (updatedState: GalactopolyGameStateData, rawMessage?: any) => void
): void {
    // Wrap the callback to normalize gameState before calling the actual callback
    wsClient.onGameUpdate((updatedState, rawMessage?: any) => {
        if (!updatedState) return;

        // Normalize gameState immediately - converts mortgagedProperties from Array (JSON) to Set (in-memory)
        const normalizedState = normalizeGameState(updatedState);

        logger.debug('[useGameWebSocket] Received gameUpdate WebSocket message', {
            currentPlayerSlot: normalizedState.currentPlayerSlot,
            hasRolled: normalizedState.hasRolled,
            turnNumber: normalizedState.turnNumber
        });

        // Process movement replays immediately (no awaits) so animations start promptly.
        if (normalizedState.recentMovementReplays && normalizedState.recentMovementReplays.length > 0) {
            processNewMovementReplays(normalizedState.recentMovementReplays);
        }

        // Clear AI action queue if the turn has ended (current player is no longer the AI player)
        if (state.currentAiPlayerSlot !== null && normalizedState.currentPlayerSlot !== state.currentAiPlayerSlot) {
            logger.debug('[useGameWebSocket] AI turn ended, clearing action queue');
            state.aiActionQueue = [];
            state.currentAiPlayerSlot = null;
            // The current banner will dismiss itself via the effect in AiActionBanner
        }

        callbacks.onGameStateUpdate(normalizedState);

        // Handle AI banners in a separate serialized async queue.
        enqueueAiBanners(updatedState, rawMessage);
    });

    wsClient.onError((err) => {
        logger.warn('[useGameWebSocket] WebSocket error:', err);
    });

    wsClient.onConnectionChange((connected) => {
        logger.debug(`[useGameWebSocket] WebSocket connection state changed: ${connected ? 'connected' : 'disconnected'}`);
    });
}

/**
 * Composable for managing game WebSocket connection
 */
export function useGameWebSocket(
    getGameId: () => string,
    getPlayerId: () => string,
    state: UseGameWebSocketState,
    callbacks: UseGameWebSocketCallbacks
): UseGameWebSocketReturn {
    let wsClient: WebSocketClient<GalactopolyGameStateData> | null = null;

    const showNextAiBanner = () => {
        if (state.aiActionQueue.length > 0) {
            const nextAction = state.aiActionQueue.shift();
            if (nextAction) {
                logger.debug('[useGameWebSocket] Showing next AI banner from queue:', nextAction.type, 'Remaining:', state.aiActionQueue.length);
                state.currentAiBanner = nextAction;
                // Increment key to force component recreation
                state.aiBannerKey = (state.aiBannerKey || 0) + 1;
            } else {
                state.currentAiBanner = null;
            }
        } else {
            logger.debug('[useGameWebSocket] No more AI banners in queue');
            state.currentAiBanner = null;
        }
    };

    const handleAiBannerDismiss = () => {
        logger.debug('[useGameWebSocket] AI banner dismissed, showing next');
        state.currentAiBanner = null;
        // Small delay to ensure component unmounts before showing next
        setTimeout(() => {
            showNextAiBanner();
            // Clear AI player slot if queue is empty
            if (state.aiActionQueue.length === 0 && !state.currentAiBanner) {
                state.currentAiPlayerSlot = null;
            }
        }, 50);
    };

    const setupWebSocket = async (): Promise<void> => {
        // Only setup WebSocket in browser (not during SSR)
        if (typeof window === 'undefined') return;

        try {
            const gameId = getGameId();
            const playerId = getPlayerId();
            logger.debug(`[useGameWebSocket] Setting up WebSocket for game ${gameId}, player ${playerId}`);

            wsClient = createWebSocketClient(playerId);
            await wsClient.connect(gameId);

            // Create AI banner queue manager
            const { enqueueAiBanners } = createAiBannerQueue(state, showNextAiBanner);

            // Setup WebSocket handlers
            setupWebSocketHandlers(wsClient, state, callbacks, enqueueAiBanners);

            wsClient.startKeepAlive();

            logger.debug('[useGameWebSocket] WebSocket setup complete');
        } catch (error) {
            logger.warn('[useGameWebSocket] WebSocket setup failed:', error);
        }
    };

    const disconnect = (): void => {
        if (wsClient) {
            wsClient.disconnect();
        }
    };

    return {
        wsClient,
        setupWebSocket,
        disconnect,
        showNextAiBanner,
        handleAiBannerDismiss
    };
}

