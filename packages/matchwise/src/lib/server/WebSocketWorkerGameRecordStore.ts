import type { GameRecord } from '$lib/game/types';
import { logger, getWorkerHttpUrl } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

export class WebSocketWorkerGameRecordStore {
    private readonly timeoutMs = 3000;

    private getWorkerBaseUrl(): string {
        const isLocal = import.meta.env.DEV ?? false;
        return getWorkerHttpUrl(WEBSOCKET_CONFIG, isLocal);
    }

    private stateUrl(gameId: string, meta = false): string {
        const baseUrl = this.getWorkerBaseUrl();
        const metaQuery = meta ? '&meta=1' : '';
        return `${baseUrl}/state?gameId=${encodeURIComponent(gameId)}${metaQuery}`;
    }

    async loadGameMeta(gameId: string): Promise<number | null> {
        const url = this.stateUrl(gameId, true);

        try {
            const res = await fetch(url, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(this.timeoutMs)
            });

            if (res.status === 404) return null;
            if (!res.ok) {
                const text = await res.text();
                logger.warn(`[WebSocketWorkerGameRecordStore] loadGameMeta failed (${res.status}): ${text}`);
                return null;
            }

            const data = (await res.json()) as { lastUpdateAt?: number };
            return typeof data.lastUpdateAt === 'number' ? data.lastUpdateAt : null;
        } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') {
                logger.warn(
                    `[WebSocketWorkerGameRecordStore] loadGameMeta timeout for game ${gameId} (worker may be down)`
                );
            } else {
                logger.warn(`[WebSocketWorkerGameRecordStore] loadGameMeta fetch failed for game ${gameId}:`, error);
            }
            return null;
        }
    }

    async loadGame(gameId: string): Promise<GameRecord | null> {
        const url = this.stateUrl(gameId);

        try {
            const res = await fetch(url, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(this.timeoutMs)
            });

            if (res.status === 404) return null;
            if (!res.ok) {
                const text = await res.text();
                logger.warn(`[WebSocketWorkerGameRecordStore] loadGame failed (${res.status}): ${text}`);
                return null;
            }

            const data = (await res.json()) as { gameRecord?: GameRecord };
            return data.gameRecord ?? null;
        } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') {
                logger.warn(
                    `[WebSocketWorkerGameRecordStore] loadGame timeout for game ${gameId} (worker may be down)`
                );
            } else {
                logger.warn(`[WebSocketWorkerGameRecordStore] loadGame fetch failed for game ${gameId}:`, error);
            }
            return null;
        }
    }

    async saveGame(gameId: string, gameRecord: GameRecord, expectedLastUpdateAt?: number): Promise<GameRecord> {
        const url = this.stateUrl(gameId);

        let res: Response;
        try {
            res = await fetch(url, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    gameRecord,
                    expectedLastUpdateAt
                }),
                signal: AbortSignal.timeout(this.timeoutMs)
            });
        } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') {
                throw new Error(
                    `[WebSocketWorkerGameRecordStore] saveGame timeout for game ${gameId} (worker may be down)`
                );
            }
            throw new Error(
                `[WebSocketWorkerGameRecordStore] saveGame fetch failed for game ${gameId}: ${error instanceof Error ? error.message : String(error)}`
            );
        }

        if (res.status === 409) {
            const body = (await res.json().catch(() => ({}))) as {
                expectedLastUpdateAt?: number;
                actualLastUpdateAt?: number;
            };
            const err = new Error('Version conflict');
            (err as { name?: string }).name = 'RemoteVersionConflict';
            (err as { expectedLastUpdateAt?: number }).expectedLastUpdateAt =
                body.expectedLastUpdateAt ?? expectedLastUpdateAt;
            (err as { actualLastUpdateAt?: number }).actualLastUpdateAt = body.actualLastUpdateAt;
            throw err;
        }

        if (!res.ok) {
            const text = await res.text();
            throw new Error(`[WebSocketWorkerGameRecordStore] saveGame failed (${res.status}): ${text}`);
        }

        const data = (await res.json()) as { success?: boolean; lastUpdateAt?: number };
        if (!data.lastUpdateAt) {
            throw new Error('[WebSocketWorkerGameRecordStore] saveGame did not return lastUpdateAt');
        }

        gameRecord.lastUpdateAt = data.lastUpdateAt;
        return gameRecord;
    }

    async deleteGame(gameId: string): Promise<void> {
        const url = this.stateUrl(gameId);

        const res = await fetch(url, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(this.timeoutMs)
        });

        if (res.status === 404) return;
        if (!res.ok) {
            const text = await res.text();
            logger.warn(`[WebSocketWorkerGameRecordStore] deleteGame failed (${res.status}): ${text}`);
        }
    }
}
