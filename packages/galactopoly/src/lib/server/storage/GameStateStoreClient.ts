/**
 * Client for the multiplayer-framework websocket worker's strongly-consistent GameStateStore.
 *
 * Backed by Durable Object storage, so reads/writes are strongly consistent for a given gameId.
 */
import type { GameRecord } from '$lib/game/entities/gameTypes';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { logger } from 'multiplayer-framework/shared';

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
    const base = WEBSOCKET_CONFIG.workerUrl.replace(/\/+$/, '');
    return `${base}/state?gameId=${encodeURIComponent(gameId)}`;
}

export class GameStateStoreClient {
    async getGameRecord(gameId: string): Promise<GameRecord | null> {
        const url = getStateUrl(gameId);
        const res = await fetch(url, { method: 'GET' });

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
        const res = await fetch(url, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                gameRecord,
                ...(expectedLastUpdateAt !== undefined ? { expectedLastUpdateAt } : {})
            })
        });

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
        const res = await fetch(url, { method: 'DELETE' });
        if (!res.ok && res.status !== 404) {
            const text = await res.text().catch(() => '');
            logger.warn(`GameStateStore DELETE failed: ${res.status} ${res.statusText} ${text}`);
        }
    }
}


