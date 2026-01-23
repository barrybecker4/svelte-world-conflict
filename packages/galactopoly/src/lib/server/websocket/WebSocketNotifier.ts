/**
 * WebSocket notification helper
 */
import { logger, getLobbyGameId } from 'multiplayer-framework/shared';
import type { GameUpdateMessage, LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

export class WebSocketNotifications {
    /**
     * Send a notification to the WebSocket worker
     */
    private static async sendNotification(
        gameId: string,
        message: any,
        errorContext: string
    ): Promise<void> {
        try {
            const workerUrl = `${WEBSOCKET_CONFIG.workerUrl}/notify`;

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
                logger.warn(`${errorContext} failed: ${response.status} ${response.statusText}`);
            } else {
                logger.debug(`${errorContext} sent for game ${gameId}`);
            }
        } catch (error) {
            logger.warn(`${errorContext} error:`, error);
        }
    }

    static async notifyGameUpdate(
        gameId: string,
        gameState: any,
        actionType?: string,
        playerEvents?: any[]
    ): Promise<void> {
        const message: GameUpdateMessage & { playerEvents?: any[] } = {
            type: 'gameUpdate',
            gameId,
            gameState,
            ...(actionType && { actionType }),
            ...(playerEvents && playerEvents.length > 0 ? { playerEvents } : {})
        };

        await this.sendNotification(gameId, message, 'WebSocket notification');
    }

    static async notifyAiAction(gameId: string, gameState: any, aiActions: any[]): Promise<void> {
        const message: GameUpdateMessage & { aiActions?: any[] } = {
            type: 'gameUpdate',
            gameId,
            gameState,
            actionType: 'ai-action',
            aiActions
        };

        await this.sendNotification(gameId, message, 'WebSocket AI action notification');
    }

    static async notifyGameStarted(gameId: string, gameState: any): Promise<void> {
        const message = {
            type: 'gameStarted',
            gameId,
            gameState
        };

        await this.sendNotification(gameId, message, 'WebSocket gameStarted notification');
    }

    static async notifyPlayerJoined(gameId: string, game: any): Promise<void> {
        const message = {
            type: 'playerJoined',
            gameId,
            gameState: game
        };

        await this.sendNotification(gameId, message, 'WebSocket playerJoined notification');
    }

    static async notifyPlayerLeft(gameId: string, playerId: string, game: any): Promise<void> {
        const message = {
            type: 'playerLeft',
            gameId,
            playerId,
            gameState: game
        };

        await this.sendNotification(gameId, message, 'WebSocket playerLeft notification');
    }

    /**
     * Notify lobby clients that a new game was created
     */
    static async lobbyGameCreated(): Promise<void> {
        const lobbyGameId = getLobbyGameId('galactopoly');
        const message: LobbyUpdateMessage = {
            type: 'lobbyUpdate',
            event: 'gameCreated',
            timestamp: Date.now()
        };
        await this.sendNotification(lobbyGameId, message, 'WebSocket lobbyGameCreated notification');
    }
}

