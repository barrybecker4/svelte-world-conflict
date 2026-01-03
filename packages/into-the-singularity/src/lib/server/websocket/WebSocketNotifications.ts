/**
 * WebSocket notification service for Into the Singularity
 * Handles sending notifications to connected clients via the WebSocket worker
 */

import type { GameStateData, GameRecord } from '$lib/game/types';
import type { GameUpdateMessage, NotificationPayload } from 'multiplayer-framework/shared';
import { logger } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

const WORKER_URL = typeof window === 'undefined' 
    ? WEBSOCKET_CONFIG.workerUrl 
    : WEBSOCKET_CONFIG.localHost || WEBSOCKET_CONFIG.workerUrl;

/**
 * Send a notification to all connected clients for a game
 */
async function notifyClients<TMessage>(
    gameId: string,
    message: TMessage
): Promise<void> {
    try {
        const url = `${WORKER_URL}/notify`;
        const payload: NotificationPayload<TMessage> = {
            gameId,
            message
        };

        await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });
    } catch (error) {
        logger.error(`Failed to notify clients for game ${gameId}:`, error);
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
    if (!game.gameState) {
        logger.warn(`Cannot send player joined for game ${gameId} - no game state`);
        return;
    }

    const gameStateData = serializeGameState(game.gameState);
    const message = {
        type: 'playerJoined' as const,
        gameId,
        gameState: gameStateData
    };

    await notifyClients(gameId, message);
}

/**
 * Serialize game state for transmission
 * Converts Maps and Dates to JSON-serializable formats
 */
function serializeGameState(gameState: any): GameStateData {
    return {
        ...gameState,
        companies: Object.fromEntries(gameState.companies),
        proposals: Object.fromEntries(gameState.proposals || new Map()),
        currentDate: gameState.currentDate instanceof Date 
            ? gameState.currentDate.toISOString() 
            : gameState.currentDate,
        timeControl: {
            baseRate: gameState.timeControl.baseRate,
            playerVotes: Object.fromEntries(gameState.timeControl.playerVotes || new Map()),
            actualRate: gameState.timeControl.calculateActualRate()
        }
    };
}

/**
 * Export as an object to match the import pattern used in routes
 */
export const WebSocketNotifications = {
    gameUpdate,
    gameStarted,
    playerJoined
};

