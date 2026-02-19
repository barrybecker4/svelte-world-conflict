/**
 * Centralized WebSocket notification service for Galactic Conflict
 * Handles notifying connected clients about game updates via the WebSocket worker
 */

import type { GalacticGameStateData, Player } from '$lib/game/entities/gameTypes';
import { getWorkerHttpUrl, isLocalDevelopment, logger, getLobbyGameId } from 'multiplayer-framework/shared';
import type { LobbyUpdateMessage } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

class WebSocketNotifier {
    private readonly timeout = 3000;
    private workerUrl: string | null = null;

    /**
     * Notify clients about a game state update
     */
    async gameUpdate(gameId: string, gameState: GalacticGameStateData): Promise<void> {
        await this.send(gameId, 'gameUpdate', { gameId, gameState });
    }

    /**
     * Notify clients that a player has joined the game
     */
    async playerJoined(gameId: string, player: Player): Promise<void> {
        await this.send(gameId, 'playerJoined', { gameId, player });
    }

    /**
     * Notify clients that a player has left the game
     */
    async playerLeft(gameId: string, playerId: string, game: any): Promise<void> {
        await this.send(gameId, 'playerLeft', { gameId, playerId, gameData: game });
    }

    /**
     * Notify clients that the game has started
     */
    async gameStarted(gameId: string, gameState: GalacticGameStateData): Promise<void> {
        await this.send(gameId, 'gameStarted', { gameId, gameState });
    }

    /**
     * Notify lobby clients that a new game was created
     */
    async lobbyGameCreated(): Promise<void> {
        const lobbyGameId = getLobbyGameId('galactic-conflict');
        const message: LobbyUpdateMessage = {
            type: 'lobbyUpdate',
            event: 'gameCreated',
            timestamp: Date.now()
        };
        await this.send(lobbyGameId, 'lobbyUpdate', message);
    }

    /**
     * Notify lobby clients that a game was updated (e.g., player joined/left)
     */
    async lobbyGameUpdated(): Promise<void> {
        const lobbyGameId = getLobbyGameId('galactic-conflict');
        const message: LobbyUpdateMessage = {
            type: 'lobbyUpdate',
            event: 'gameUpdated',
            timestamp: Date.now()
        };
        await this.send(lobbyGameId, 'lobbyUpdate', message);
    }

    /**
     * Send a notification to the WebSocket worker
     */
    private async send(gameId: string, type: string, payload: Record<string, unknown>): Promise<void> {
        try {
            const workerUrl = this.getWorkerUrl();
            logger.info(
                `[WebSocketNotifier] Sending ${type} for game ${gameId.substring(0, 12)} to ${workerUrl}/notify`
            );

            const body = JSON.stringify({
                gameId,
                message: {
                    type,
                    ...payload
                }
            });

            const response = await fetch(`${workerUrl}/notify`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body,
                signal: AbortSignal.timeout(this.timeout)
            });

            if (!response.ok) {
                const errorText = await response.text();
                logger.error(
                    `[WebSocketNotifier] Worker error ${response.status} for ${type} game ${gameId.substring(0, 12)}: ${errorText}`
                );
                throw new Error(`WebSocket worker returned ${response.status}: ${errorText}`);
            }

            const result = (await response.json()) as { success?: boolean; sentCount?: number };

            if (result.sentCount === 0) {
                logger.warn(
                    `[WebSocketNotifier] No clients received ${type} for game ${gameId.substring(0, 12)} (no active connections)`
                );
            } else {
                logger.info(
                    `[WebSocketNotifier] Sent ${type} to ${result.sentCount} client(s) for game ${gameId.substring(0, 12)}`
                );
            }
        } catch (error) {
            // Log error but don't throw - notification failures shouldn't break game logic
            const errorMessage = error instanceof Error ? error.message : String(error);
            logger.error(
                `[WebSocketNotifier] Failed to send ${type} for game ${gameId.substring(0, 12)}: ${errorMessage}`
            );
            // Re-throw so callers can handle it if needed (e.g., retry logic)
            throw error;
        }
    }

    /**
     * Get the WebSocket worker URL (cached after first call)
     */
    private getWorkerUrl(): string {
        if (this.workerUrl) return this.workerUrl;

        // Server-side: we can't use window.location, so we check dev mode
        // In dev mode (vite dev), use localhost. In production (Cloudflare Pages), use production URL
        // IMPORTANT: import.meta.env.DEV is false in production builds, even on Cloudflare Pages
        const isLocal = import.meta.env.DEV ?? false;

        this.workerUrl = getWorkerHttpUrl(WEBSOCKET_CONFIG, isLocal);
        logger.debug(`[WebSocketNotifier] Using worker URL: ${this.workerUrl} (isLocal: ${isLocal})`);
        return this.workerUrl;
    }
}

const notifier = new WebSocketNotifier();

export const WebSocketNotifications = {
    gameUpdate: (gameId: string, gameState: GalacticGameStateData) => notifier.gameUpdate(gameId, gameState),
    playerJoined: (gameId: string, player: Player) => notifier.playerJoined(gameId, player),
    playerLeft: (gameId: string, playerId: string, game: any) => notifier.playerLeft(gameId, playerId, game),
    gameStarted: (gameId: string, gameState: GalacticGameStateData) => notifier.gameStarted(gameId, gameState),
    lobbyGameCreated: () => notifier.lobbyGameCreated(),
    lobbyGameUpdated: () => notifier.lobbyGameUpdated()
};
