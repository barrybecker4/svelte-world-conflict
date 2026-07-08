/**
 * Shared utilities for sending WebSocket notifications to the worker
 */

import type { WebSocketConfig } from '../platform/config';
import type { BaseMessage } from '../protocol';
import { postNotification } from './transport';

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
 * Send a notification to the WebSocket worker.
 * Failures are logged and swallowed so API routes are not broken.
 */
export async function sendNotification(options: SendNotificationOptions): Promise<void> {
    await postNotification({
        ...options,
        onFailure: 'swallow'
    });
}

/**
 * Helper to create a lobby game created notification
 * @param gameIdentifier - Game identifier (e.g., 'galactic-conflict', 'world-conflict')
 * @returns Lobby game ID
 */
export function getLobbyGameId(gameIdentifier: string): string {
    return `lobby-${gameIdentifier}`;
}
