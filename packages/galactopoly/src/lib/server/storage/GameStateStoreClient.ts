/**
 * Client for the multiplayer-framework websocket worker's strongly-consistent GameStateStore.
 *
 * Backed by Durable Object storage, so reads/writes are strongly consistent for a given gameId.
 */
import type { GameRecord } from '#lib/game/entities/gameTypes.js';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { getWorkerHttpUrl, logger } from 'multiplayer-framework/shared';

/** Request timeout for worker HTTP calls (connect + response). Node default is 10s; we use 20s for slow networks. */
const REQUEST_TIMEOUT_MS = 20_000;

/** Message thrown when fetch to the worker fails (timeout, DNS, unreachable). */
export const GAME_SERVER_UNREACHABLE_MESSAGE =
    'Could not reach game server. Please check your connection and try again.';

function isNetworkError(error: unknown): boolean {
    if (error instanceof TypeError && error.message === 'fetch failed') return true;
    const e = error as { cause?: { name?: string }; name?: string };
    return e?.cause?.name === 'ConnectTimeoutError' || e?.name === 'AbortError';
}

export class VersionConflictError extends Error {
    readonly expectedLastUpdateAt?: number;
    readonly actualLastUpdateAt?: number;

    constructor(message: string, expectedLastUpdateAt?: number, actualLastUpdateAt?: number) {
        super(message);
        this.name = 'VersionConflictError';
        this.expectedLastUpdateAt = expectedLastUpdateAt;
        this.actualLastUpdateAt = actualLastUpdateAt;
    }
}

function getStateUrl(gameId: string): string {
    const base = getWorkerHttpUrl(WEBSOCKET_CONFIG, import.meta.env.DEV).replace(/\/+$/, '');
    return `${base}/state?gameId=${encodeURIComponent(gameId)}`;
}

export class GameStateStoreClient {
    async getGameRecord(gameId: string): Promise<GameRecord | null> {
        const url = getStateUrl(gameId);
        let res: Response;
        try {
            res = await fetch(url, {
                method: 'GET',
                signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
            });
        } catch (error) {
            if (isNetworkError(error)) {
                logger.warn('[GameStateStoreClient] getGameRecord unreachable:', (error as Error).cause ?? error);
                throw new Error(GAME_SERVER_UNREACHABLE_MESSAGE);
            }
            throw error;
        }

        if (res.status === 404) return null;
        if (!res.ok) {
            const text = await res.text().catch(() => '');
            throw new Error(`GameStateStore GET failed: ${res.status} ${res.statusText} ${text}`);
        }

        const data = (await res.json()) as { gameRecord?: GameRecord };
        return data?.gameRecord ?? null;
    }

    async putGameRecord(
        gameId: string,
        gameRecord: GameRecord,
        expectedLastUpdateAt?: number
    ): Promise<{ lastUpdateAt: number }> {
        const url = getStateUrl(gameId);
        let res: Response;
        try {
            res = await fetch(url, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    gameRecord,
                    ...(expectedLastUpdateAt !== undefined ? { expectedLastUpdateAt } : {})
                }),
                signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
            });
        } catch (error) {
            if (isNetworkError(error)) {
                logger.warn('[GameStateStoreClient] putGameRecord unreachable:', (error as Error).cause ?? error);
                throw new Error(GAME_SERVER_UNREACHABLE_MESSAGE);
            }
            throw error;
        }

        if (res.status === 409) {
            const body = (await res.json().catch(() => ({}))) as any;
            throw new VersionConflictError(
                body?.error || 'Version conflict',
                body?.expectedLastUpdateAt,
                body?.actualLastUpdateAt
            );
        }

        if (!res.ok) {
            const text = await res.text().catch(() => '');
            throw new Error(`GameStateStore PUT failed: ${res.status} ${res.statusText} ${text}`);
        }

        const data = (await res.json()) as { success?: boolean; lastUpdateAt?: number };
        if (typeof data?.lastUpdateAt !== 'number') {
            throw new Error('GameStateStore PUT missing lastUpdateAt');
        }
        return { lastUpdateAt: data.lastUpdateAt };
    }

    async deleteGameRecord(gameId: string): Promise<void> {
        const url = getStateUrl(gameId);
        try {
            const res = await fetch(url, {
                method: 'DELETE',
                signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS)
            });
            if (!res.ok && res.status !== 404) {
                const text = await res.text().catch(() => '');
                logger.warn(`GameStateStore DELETE failed: ${res.status} ${res.statusText} ${text}`);
            }
        } catch (error) {
            if (isNetworkError(error)) {
                logger.warn('[GameStateStoreClient] deleteGameRecord unreachable:', (error as Error).cause ?? error);
            }
            // Don't throw on delete failures - caller may still want to clean up KV
        }
    }
}
