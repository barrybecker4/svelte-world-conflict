/**
 * WebSocket notification service for Into the Singularity
 * Handles sending notifications to connected clients via the WebSocket worker
 */

import type { GameStateData, GameRecord } from '$lib/game/types';
import type { GameUpdateMessage, NotificationPayload } from 'multiplayer-framework/shared';
import { logger, getWorkerHttpUrl, isLocalDevelopment } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { serializeGameState } from '$lib/game/gameStateSerializer';

function shouldUseLocalWorker(): boolean {
    // Browser: use hostname-based detection.
    const browserLocal = isLocalDevelopment();

    // Server (Node): rely on build flag.
    const maybeProcess = (globalThis as any).process as any;
    const isNode = !!maybeProcess?.versions?.node;
    const nodeLocal = isNode && (import.meta.env.DEV ?? false);

    return (browserLocal || nodeLocal) && !!WEBSOCKET_CONFIG.localHost;
}

const WORKER_URL = getWorkerHttpUrl(WEBSOCKET_CONFIG, shouldUseLocalWorker());

// Timeout for WebSocket notifications (5 seconds should be enough for most payloads)
const NOTIFICATION_TIMEOUT_MS = 5000;

/**
 * Send a notification to all connected clients for a game
 */
async function notifyClients<TMessage>(
    gameId: string,
    message: TMessage
): Promise<void> {
    let bodySizeKB = 0;
    try {
        const url = `${WORKER_URL}/notify`;
        const payload: NotificationPayload<TMessage> = {
            gameId,
            message
        };

        const body = JSON.stringify(payload);
        bodySizeKB = Math.round(Buffer.byteLength(body, 'utf8') / 1024);
        
        // Log large payloads for debugging
        if (bodySizeKB > 1000) {
            logger.warn(`Large notification payload for game ${gameId}: ${bodySizeKB}KB`);
        }

        const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
            signal: AbortSignal.timeout(NOTIFICATION_TIMEOUT_MS)
        });

        if (!response.ok) {
            const errorText = await response.text();
            logger.error(`WebSocket worker error for game ${gameId}: ${response.status} - ${errorText}`);
        }
    } catch (error) {
        // Distinguish timeout/connection errors (expected for large payloads) from other errors
        if (error instanceof Error) {
            const isConnectionError = 
                error.name === 'AbortError' || 
                error.message.includes('fetch failed') ||
                (error.cause && typeof error.cause === 'object' && 'code' in error.cause && error.cause.code === 'UND_ERR_SOCKET');
            
            if (isConnectionError) {
                // Log at warn level for expected connection issues with large payloads
                logger.warn(`Notification connection issue for game ${gameId} (payload: ${bodySizeKB}KB) - ${error.name}: ${error.message}`);
            } else {
                logger.error(`Failed to notify clients for game ${gameId}:`, error);
            }
        } else {
            logger.error(`Failed to notify clients for game ${gameId}:`, error);
        }
        // Don't throw - notification failures shouldn't break the API
    }
}

/**
 * Notify clients of a game state update
 */
async function gameUpdate(game: GameRecord): Promise<void> {
    if (!game.gameState) {
        logger.warn(`Cannot send game update for game ${game.gameId} - no game state`);
        return;
    }

    const gameStateData = serializeGameState(game.gameState);
    const message: GameUpdateMessage<GameStateData> = {
        type: 'gameUpdate',
        gameId: game.gameId,
        gameState: gameStateData
    };

    await notifyClients(game.gameId, message);
}

/**
 * Notify clients that a game has started
 */
async function gameStarted(gameId: string, game: GameRecord): Promise<void> {
    if (!game.gameState) {
        logger.warn(`Cannot send game started for game ${gameId} - no game state`);
        return;
    }

    const gameStateData = serializeGameState(game.gameState);
    const message = {
        type: 'gameStarted' as const,
        gameId,
        gameState: gameStateData
    };

    await notifyClients(gameId, message);
}

/**
 * Notify clients that a player has joined
 */
async function playerJoined(gameId: string, game: GameRecord): Promise<void> {
    // For PENDING games, send pending configuration instead of game state
    const message = {
        type: 'playerJoined' as const,
        gameId,
        players: game.players,
        pendingConfiguration: game.pendingConfiguration
    };

    await notifyClients(gameId, message);
}


/**
 * Export as an object to match the import pattern used in routes
 */
export const WebSocketNotifications = {
    gameUpdate,
    gameStarted,
    playerJoined
};
