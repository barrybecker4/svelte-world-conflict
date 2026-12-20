import { logger } from 'multiplayer-framework/shared';
import { isConnectionError } from '../networkUtils';
import type { NotifyEnv } from './notifyTypes';

const TIMEOUT = 3000;

export function serviceAuthHeaders(env?: Record<string, unknown>): Record<string, string> {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const secret = env?.SERVICE_AUTH_SECRET as string | undefined;
    if (secret) headers['X-Service-Auth'] = secret;
    return headers;
}

async function logNotifyHttpFailure(gameId: string, label: string, workerUrl: string, res: Response): Promise<void> {
    const text = await res.text().catch(() => '');
    logger.warn(`WebSocket notify failed for ${gameId} (${label}, ${workerUrl}, ${res.status}): ${text}`);
}

export async function postNotify(
    workerUrl: string,
    gameId: string,
    message: unknown,
    label: string,
    env?: NotifyEnv
): Promise<void> {
    try {
        const res = await fetch(`${workerUrl}/notify`, {
            method: 'POST',
            headers: serviceAuthHeaders(env),
            body: JSON.stringify({ gameId, message }),
            signal: AbortSignal.timeout(TIMEOUT)
        });
        if (!res.ok) await logNotifyHttpFailure(gameId, label, workerUrl, res);
    } catch (error) {
        if (isConnectionError(error)) {
            logger.debug(`Notification skipped for ${gameId} (${label}) - worker not available`);
        } else {
            logger.error(`Failed to notify clients for ${gameId} (${label}):`, error);
        }
    }
}

export async function postResume(gameId: string, workerUrl: string, env?: NotifyEnv): Promise<void> {
    try {
        const res = await fetch(`${workerUrl}/resume?gameId=${encodeURIComponent(gameId)}`, {
            method: 'POST',
            headers: serviceAuthHeaders(env),
            body: JSON.stringify({ gameId }),
            signal: AbortSignal.timeout(TIMEOUT)
        });
        if (!res.ok) {
            const text = await res.text().catch(() => '');
            logger.warn(`Resume failed for ${gameId} (${workerUrl}, ${res.status}): ${text}`);
        }
    } catch (error) {
        if (isConnectionError(error)) {
            logger.debug(`Resume skipped for ${gameId} - session worker not available`);
        } else {
            logger.warn(`Failed to resume session for ${gameId}:`, error);
        }
    }
}

export async function notifyGameEvent(
    type: 'gameUpdate' | 'gameStarted',
    game: { gameId: string },
    gameState: unknown,
    env: NotifyEnv | undefined,
    sessionUrl: string,
    multiplayerUrl: string,
    clientGameState: unknown = gameState
): Promise<void> {
    const timestamp = Date.now();
    await Promise.all([
        postNotify(sessionUrl, game.gameId, { type, gameState, timestamp }, 'session', env),
        postNotify(multiplayerUrl, game.gameId, { type, gameState: clientGameState, timestamp }, 'multiplayer', env)
    ]);
}
