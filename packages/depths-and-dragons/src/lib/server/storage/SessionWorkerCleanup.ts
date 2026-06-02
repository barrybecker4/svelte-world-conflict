import { resolveNotifyWorkerUrl } from '../websocket/WebSocketNotifier';
import { SESSION_WORKER_CONFIG } from '$lib/websocket-config';
import { logger } from 'multiplayer-framework/shared';
import { isConnectionError } from '../networkUtils';

const TIMEOUT_MS = 5000;

function getSessionWorkerBaseUrl(platform?: App.Platform): string {
    const env = platform?.env as Record<string, string> | undefined;
    return resolveNotifyWorkerUrl(SESSION_WORKER_CONFIG, env?.SESSION_WORKER_URL);
}

function serviceAuthHeaders(platform?: App.Platform): Record<string, string> {
    const headers: Record<string, string> = {};
    const secret = (platform?.env as Record<string, string> | undefined)?.SERVICE_AUTH_SECRET;
    if (secret) headers['X-Service-Auth'] = secret;
    return headers;
}

export class SessionWorkerCleanup {
    /** Best-effort delete of R2 scene images and session KV copy. */
    static async deleteGameArtifacts(gameId: string, platform?: App.Platform): Promise<void> {
        const base = getSessionWorkerBaseUrl(platform);
        const url = `${base}/internal/game/${encodeURIComponent(gameId)}`;

        try {
            const res = await fetch(url, {
                method: 'DELETE',
                headers: serviceAuthHeaders(platform),
                signal: AbortSignal.timeout(TIMEOUT_MS)
            });
            if (!res.ok) {
                logger.warn(`[SessionWorkerCleanup] delete failed for ${gameId}: ${res.status}`);
            }
        } catch (error) {
            if (isConnectionError(error)) {
                logger.debug(`[SessionWorkerCleanup] session worker unreachable for ${gameId}`);
            } else {
                logger.warn(`[SessionWorkerCleanup] delete error for ${gameId}:`, error);
            }
        }
    }
}
