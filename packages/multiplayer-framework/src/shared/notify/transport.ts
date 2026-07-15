/**
 * Shared HTTP POST transport for WebSocket worker /notify.
 */

import { getWorkerHttpUrl, shouldUseLocalWebSocketWorker, type WebSocketConfig } from '../platform/config';
import { logger } from '../platform/logger';
import type { BaseMessage, NotificationPayload, NotificationResponse } from '../protocol';

export type NotifyFailurePolicy = 'swallow' | 'throw';

export interface PostNotificationOptions {
    gameId: string;
    message: BaseMessage;
    timeout?: number;
    onFailure: NotifyFailurePolicy;
    /** Room worker base URL (e.g. tank-battle room DO); takes precedence over config. */
    workerUrl?: string;
    config?: WebSocketConfig;
    useLocal?: boolean;
}

export function resolveNotifyUrl(
    options: Pick<PostNotificationOptions, 'workerUrl' | 'config' | 'useLocal'>
): string {
    if (options.workerUrl) {
        return `${options.workerUrl.replace(/\/$/, '')}/notify`;
    }
    if (!options.config) {
        throw new Error('resolveNotifyUrl requires workerUrl or config');
    }
    const shouldUseLocal = options.useLocal ?? shouldUseLocalWebSocketWorker(options.config);
    return `${getWorkerHttpUrl(options.config, shouldUseLocal)}/notify`;
}

function isConnectionError(error: unknown): boolean {
    if (!(error instanceof Error)) {
        return false;
    }
    if (error.name === 'AbortError' || error.name === 'TimeoutError' || error.message.includes('fetch failed')) {
        return true;
    }
    const cause = error.cause;
    return typeof cause === 'object' && cause !== null && 'code' in cause && cause.code === 'UND_ERR_SOCKET';
}

export async function postNotification(options: PostNotificationOptions): Promise<void> {
    const { gameId, message, timeout = 3000, onFailure } = options;
    const notifyUrl = resolveNotifyUrl(options);
    const payload: NotificationPayload = { gameId, message };

    logger.debug(`WebSocket notify: ${message.type} for game ${gameId} to ${notifyUrl}`);

    try {
        const response = await fetch(notifyUrl, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
            signal: AbortSignal.timeout(timeout)
        });

        if (!response.ok) {
            const errorText = await response.text();
            if (onFailure === 'throw') {
                throw new Error(`Notify failed (${response.status}): ${errorText}`);
            }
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
        if (onFailure === 'throw') {
            throw error;
        }

        if (error instanceof Error) {
            if (isConnectionError(error)) {
                logger.debug(`Notification skipped for game ${gameId} - worker not available (expected in local dev)`);
            } else {
                logger.error(`Failed to notify clients for game ${gameId}:`, error);
            }
        } else {
            logger.error(`Failed to notify clients for game ${gameId}:`, error);
        }
    }
}
