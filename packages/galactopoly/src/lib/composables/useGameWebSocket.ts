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
import { addEvent } from '$lib/client/stores/playerEventStore';
import { aiActionToPlayerEvent, getPlayerBySlot } from '$lib/client/utils/eventDetection';
import { audioSystem } from '$lib/client/audio';
import { SOUNDS } from '$lib/client/audio/sounds';

export interface UseGameWebSocketState {
    // State interface kept for backward compatibility but no longer used for banners
}

export interface UseGameWebSocketCallbacks {
    onGameStateUpdate: (gameState: GalactopolyGameStateData) => void;
    /** Called when WebSocket transitions from disconnected to connected (e.g. after tab visible or network restore). */
    onConnectionRestored?: () => void;
}

export interface UseGameWebSocketReturn {
    wsClient: WebSocketClient<GalactopolyGameStateData> | null;
    setupWebSocket: () => Promise<void>;
    disconnect: () => void;
}

/**
 * Create WebSocket client
 */
function createWebSocketClient(playerId: string): WebSocketClient<GalactopolyGameStateData> {
    return new WebSocketClient<GalactopolyGameStateData>(WEBSOCKET_CONFIG, playerId);
}

/**
 * Process AI actions and add them to the event store
 */
function processAiActions(
    updatedState: GalactopolyGameStateData,
    rawMessage?: any
): void {
    if (!rawMessage?.aiActions || !Array.isArray(rawMessage.aiActions)) return;

    const actions = rawMessage.aiActions as AiAction[];
    
    // Process each AI action and add to event store
    actions.forEach((action: AiAction) => {
        // Skip 'none' type actions
        if (action.type === 'none') return;

        // Get the player for this action (should be the current player)
        const player = getPlayerBySlot(updatedState, updatedState.currentPlayerSlot);
        if (!player) {
            logger.warn('[useGameWebSocket] Could not find player for AI action', {
                slotIndex: updatedState.currentPlayerSlot,
                actionType: action.type
            });
            return;
        }

        // Convert AI action to player event
        const event = aiActionToPlayerEvent(action, player, updatedState);
        if (event) {
            addEvent(event);
            logger.debug('[useGameWebSocket] Added AI action to event store', {
                playerName: player.name,
                eventType: action.type
            });
        }
    });
}

/**
 * Process broadcast player events (usually from human actions) and add them to the event store
 */
function processPlayerEvents(rawMessage?: any): void {
    if (!rawMessage?.playerEvents || !Array.isArray(rawMessage.playerEvents)) return;

    rawMessage.playerEvents.forEach((evt: any) => {
        // Expecting server/broadcast payload with id+timestamp
        if (!evt || !evt.id) return;
        addEvent(evt);
        
        // Play sound for complete-set events
        if (evt.eventType === 'complete-set') {
            audioSystem.playSound(SOUNDS.SET_COMPLETED).catch(err => {
                logger.warn('[useGameWebSocket] Failed to play set completion sound:', err);
            });
        }
    });
}

/**
 * Setup WebSocket handlers
 */
function setupWebSocketHandlers(
    wsClient: WebSocketClient<GalactopolyGameStateData>,
    callbacks: UseGameWebSocketCallbacks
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

        callbacks.onGameStateUpdate(normalizedState);

        // Process AI actions and add to event store
        // Wait for animations to complete before processing events
        waitForPlayerAnimations(normalizedState.currentPlayerSlot, 10000)
            .then(() => {
                processPlayerEvents(rawMessage);
                processAiActions(normalizedState, rawMessage);
            })
            .catch(err => {
                logger.warn('[useGameWebSocket] Failed waiting for animations before processing AI actions:', err);
                // Still process events even if animation wait fails
                processPlayerEvents(rawMessage);
                processAiActions(normalizedState, rawMessage);
            });
    });

    wsClient.onError((err) => {
        logger.warn('[useGameWebSocket] WebSocket error:', err);
    });

    let hasSeenDisconnect = false;
    wsClient.onConnectionChange((connected) => {
        if (!connected) {
            hasSeenDisconnect = true;
        } else if (hasSeenDisconnect) {
            hasSeenDisconnect = false;
            callbacks.onConnectionRestored?.();
        }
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

    const setupWebSocket = async (): Promise<void> => {
        // Only setup WebSocket in browser (not during SSR)
        if (typeof window === 'undefined') return;

        try {
            const gameId = getGameId();
            const playerId = getPlayerId();
            
            if (!gameId || !playerId) {
                logger.warn('[useGameWebSocket] Missing gameId or playerId, skipping WebSocket setup');
                return;
            }
            
            logger.debug(`[useGameWebSocket] Setting up WebSocket for game ${gameId}, player ${playerId}`);

            wsClient = createWebSocketClient(playerId);
            
            // Add timeout to prevent hanging
            const connectPromise = wsClient.connect(gameId);
            const timeoutPromise = new Promise((_, reject) => 
                setTimeout(() => reject(new Error('WebSocket connection timeout')), 10000)
            );
            
            await Promise.race([connectPromise, timeoutPromise]);

            // Setup WebSocket handlers
            setupWebSocketHandlers(wsClient, callbacks);

            wsClient.startKeepAlive();

            logger.debug('[useGameWebSocket] WebSocket setup complete');
        } catch (error) {
            logger.warn('[useGameWebSocket] WebSocket setup failed:', error);
            // Don't throw - allow game to continue without WebSocket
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
        disconnect
    };
}
