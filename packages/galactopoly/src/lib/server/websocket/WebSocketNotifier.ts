/**
 * WebSocket notification helper
 */
import { logger } from 'multiplayer-framework/shared';
import type { GameUpdateMessage } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

export class WebSocketNotifications {
    static async notifyGameUpdate(
        gameId: string,
        gameState: any,
        actionType?: string,
        playerEvents?: any[]
    ): Promise<void> {
        try {
            const workerUrl = `${WEBSOCKET_CONFIG.workerUrl}/notify`;
            
            const message: GameUpdateMessage & { playerEvents?: any[] } = {
                type: 'gameUpdate',
                gameId,
                gameState,
                ...(actionType && { actionType }),
                ...(playerEvents && playerEvents.length > 0 ? { playerEvents } : {})
            };

            const payload = {
                gameId,
                message
            };

            const response = await fetch(workerUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                logger.warn(`WebSocket notification failed: ${response.status} ${response.statusText}`);
            } else {
                logger.debug(`WebSocket notification sent for game ${gameId}`);
            }
        } catch (error) {
            logger.warn('WebSocket notification error:', error);
        }
    }

    static async notifyAiAction(gameId: string, gameState: any, aiActions: any[]): Promise<void> {
        try {
            const workerUrl = `${WEBSOCKET_CONFIG.workerUrl}/notify`;
            
            const message: GameUpdateMessage & { aiActions?: any[] } = {
                type: 'gameUpdate',
                gameId,
                gameState,
                actionType: 'ai-action',
                aiActions
            };

            const payload = {
                gameId,
                message
            };

            const response = await fetch(workerUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                logger.warn(`WebSocket AI action notification failed: ${response.status}`);
            }
        } catch (error) {
            logger.warn('WebSocket AI action notification error:', error);
        }
    }

    static async notifyGameStarted(gameId: string, gameState: any): Promise<void> {
        try {
            const workerUrl = `${WEBSOCKET_CONFIG.workerUrl}/notify`;
            
            const message = {
                type: 'gameStarted',
                gameId,
                gameState
            };

            const payload = {
                gameId,
                message
            };

            const response = await fetch(workerUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                logger.warn(`WebSocket gameStarted notification failed: ${response.status} ${response.statusText}`);
            } else {
                logger.debug(`WebSocket gameStarted notification sent for game ${gameId}`);
            }
        } catch (error) {
            logger.warn('WebSocket gameStarted notification error:', error);
        }
    }

    static async notifyPlayerJoined(gameId: string, game: any): Promise<void> {
        try {
            const workerUrl = `${WEBSOCKET_CONFIG.workerUrl}/notify`;
            
            const message = {
                type: 'playerJoined',
                gameId,
                gameState: game
            };

            const payload = {
                gameId,
                message
            };

            const response = await fetch(workerUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                logger.warn(`WebSocket playerJoined notification failed: ${response.status} ${response.statusText}`);
            } else {
                logger.debug(`WebSocket playerJoined notification sent for game ${gameId}`);
            }
        } catch (error) {
            logger.warn('WebSocket playerJoined notification error:', error);
        }
    }
}

