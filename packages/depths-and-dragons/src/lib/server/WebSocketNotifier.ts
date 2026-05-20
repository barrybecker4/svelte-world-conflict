import { getLobbyGameId, getWorkerHttpUrl, isLocalDevelopment, logger } from 'multiplayer-framework/shared';
import type { LobbyUpdateMessage } from 'multiplayer-framework/shared';
import type { GameRecord } from '$lib/game/types';
import { GAME_IDENTIFIER } from '$lib/gameBranding';
import { WEBSOCKET_CONFIG, SESSION_WORKER_CONFIG } from '$lib/websocket-config';
import { isConnectionError } from './networkUtils';

const TIMEOUT = 3000;

function getMultiplayerWorkerUrl(): string {
    const inBrowser = typeof window !== 'undefined';
    const inDevServer = !inBrowser && typeof process !== 'undefined' && process.env?.NODE_ENV === 'development';
    const useLocal = !!WEBSOCKET_CONFIG.localHost && (isLocalDevelopment() || inDevServer);
    return getWorkerHttpUrl(WEBSOCKET_CONFIG, useLocal);
}

function getSessionWorkerUrl(): string {
    const inBrowser = typeof window !== 'undefined';
    const inDevServer = !inBrowser && typeof process !== 'undefined' && process.env?.NODE_ENV === 'development';
    const useLocal = !!SESSION_WORKER_CONFIG.localHost && (isLocalDevelopment() || inDevServer);
    return getWorkerHttpUrl(SESSION_WORKER_CONFIG, useLocal);
}

async function postNotify(workerUrl: string, gameId: string, message: unknown, label: string): Promise<void> {
    try {
        const res = await fetch(`${workerUrl}/notify`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ gameId, message }),
            signal: AbortSignal.timeout(TIMEOUT)
        });
        if (!res.ok) {
            const text = await res.text().catch(() => '');
            logger.warn(`WebSocket notify failed for ${gameId} (${label}, ${res.status}): ${text}`);
        }
    } catch (error) {
        if (isConnectionError(error)) {
            logger.debug(`Notification skipped for ${gameId} (${label}) - worker not available`);
        } else {
            logger.error(`Failed to notify clients for ${gameId} (${label}):`, error);
        }
    }
}

export const WebSocketNotifications = {
    async lobbyGameCreated(): Promise<void> {
        const lobbyGameId = getLobbyGameId(GAME_IDENTIFIER);
        const message: LobbyUpdateMessage = {
            type: 'lobbyUpdate',
            event: 'gameCreated',
            timestamp: Date.now()
        };
        await postNotify(getMultiplayerWorkerUrl(), lobbyGameId, message, 'lobby');
    },

    async gameUpdate(game: GameRecord): Promise<void> {
        const payload = { type: 'gameUpdate', gameState: game, timestamp: Date.now() };
        await Promise.all([
            postNotify(getSessionWorkerUrl(), game.gameId, payload, 'session'),
            postNotify(getMultiplayerWorkerUrl(), game.gameId, payload, 'multiplayer')
        ]);
    },

    async gameStarted(game: GameRecord): Promise<void> {
        const payload = { type: 'gameStarted', gameState: game, timestamp: Date.now() };
        await Promise.all([
            postNotify(getSessionWorkerUrl(), game.gameId, payload, 'session'),
            postNotify(getMultiplayerWorkerUrl(), game.gameId, payload, 'multiplayer')
        ]);
    },

    async resumeSession(gameId: string): Promise<void> {
        try {
            const workerUrl = getSessionWorkerUrl();
            await fetch(`${workerUrl}/resume?gameId=${encodeURIComponent(gameId)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ gameId }),
                signal: AbortSignal.timeout(TIMEOUT)
            });
        } catch (error) {
            if (isConnectionError(error)) {
                logger.debug(`Resume skipped for ${gameId} - session worker not available`);
            } else {
                logger.warn(`Failed to resume session for ${gameId}:`, error);
            }
        }
    }
};
