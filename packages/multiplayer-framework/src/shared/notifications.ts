/**
 * Shared utilities for sending WebSocket notifications to the worker
 */

import { logger } from './logger';
import { getWorkerHttpUrl, isLocalDevelopment, type WebSocketConfig } from './config';
import type { BaseMessage, NotificationPayload, NotificationResponse } from './types';

export interface SendNotificationOptions {
    /** WebSocket configuration */
    config: WebSocketConfig;
    /** Game ID to send notification to */
    gameId: string;
    /** Message to send */
    message: BaseMessage;
    /** Timeout in milliseconds (default: 3000) */
    timeout?: number;
    /** Whether to use local worker URL (default: auto-detect) */
    useLocal?: boolean;
}

/**
 * Send a notification to the WebSocket worker
 * This is a shared utility that can be used by all games
 */
export async function sendNotification(options: SendNotificationOptions): Promise<void> {
    const { config, gameId, message, timeout = 3000, useLocal } = options;

    try {
        // Determine if we should use local worker
        const shouldUseLocal = useLocal ?? (isLocalDevelopment() && !!config.localHost);
        const workerUrl = getWorkerHttpUrl(config, shouldUseLocal);
        const notifyUrl = `${workerUrl}/notify`;

        const payload: NotificationPayload = {
            gameId,
            message
        };

        logger.debug(`WebSocket notify: ${message.type} for game ${gameId} to ${notifyUrl}`);

        const response = await fetch(notifyUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(timeout)
        });

        if (!response.ok) {
            const errorText = await response.text();
            logger.error(`WebSocket worker error: ${response.status} - ${errorText}`);
            return;
        }

        const result = (await response.json()) as NotificationResponse;

        if (result.sentCount === 0) {
            logger.debug(`No clients received ${message.type} for game ${gameId}`);
        } else {
            logger.debug(`Sent ${message.type} to ${result.sentCount} clients for game ${gameId}`);
        }
    } catch (error) {
        // Distinguish timeout/connection errors (expected when worker isn't running) from other errors
        if (error instanceof Error) {
            const isConnectionError =
                error.name === 'AbortError' ||
                error.name === 'TimeoutError' ||
                error.message.includes('fetch failed') ||
                (error.cause &&
                    typeof error.cause === 'object' &&
                    'code' in error.cause &&
                    error.cause.code === 'UND_ERR_SOCKET');

            if (isConnectionError) {
                logger.debug(`Notification skipped for game ${gameId} - worker not available (expected in local dev)`);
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
 * Helper to create a lobby game created notification
 * @param gameIdentifier - Game identifier (e.g., 'galactic-conflict', 'world-conflict')
 * @returns Lobby game ID
 */
export function getLobbyGameId(gameIdentifier: string): string {
    return `lobby-${gameIdentifier}`;
}
