/**
 * WebSocketWorkerGameRecordStore
 * Provides strongly-consistent game state storage via Durable Objects
 *
 * This avoids KV's eventual consistency issues for active games.
 * Uses the GameStateStore endpoint in the WebSocket DO.
 *
 * Timeouts are generous to tolerate:
 * - Durable Object cold starts (evicted DO can take 2-5s to spin up)
 * - Large game state serialization and network transfer
 * - Transient network latency
 */

import type { GameRecord } from '$lib/game/types';
import { logger, getWorkerHttpUrl } from 'multiplayer-framework/shared';
import { isConnectionError, isTimeoutError } from '../networkUtils';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

const LOAD_TIMEOUT_MS = 5000;
const SAVE_TIMEOUT_MS = 6000;
const SAVE_MAX_RETRIES = 2;

export class WebSocketWorkerGameRecordStore {
    private getWorkerBaseUrl(): string {
        // Prefer local worker only when running under Node (SvelteKit dev server).
        // In Cloudflare Worker runtimes (including `wrangler` dev for the app), `localhost`
        // is not reachable in the same way, so we must use the configured workerUrl.
        const maybeProcess = (globalThis as any).process as any;
        const isNode = !!maybeProcess?.versions?.node;
        const isLocal = isNode && (import.meta.env.DEV ?? false);
        return getWorkerHttpUrl(WEBSOCKET_CONFIG, isLocal);
    }

    /**
     * Load only lastUpdateAt for a game (GET /state?meta=1).
     * Avoids loading the full game record in the worker; use after save or when only version is needed.
     */
    async loadGameMeta(gameId: string): Promise<{ lastUpdateAt: number } | null> {
        const baseUrl = this.getWorkerBaseUrl();
        const url = `${baseUrl}/state?gameId=${encodeURIComponent(gameId)}&meta=1`;

        try {
            const res = await fetch(url, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(LOAD_TIMEOUT_MS)
            });

            if (res.status === 404) return null;
            if (!res.ok) {
                const text = await res.text();
                logger.warn(`[WebSocketWorkerGameRecordStore] loadGameMeta failed (${res.status}): ${text}`);
                return null;
            }

            const data = (await res.json()) as { lastUpdateAt?: number };
            return typeof data.lastUpdateAt === 'number' ? { lastUpdateAt: data.lastUpdateAt } : null;
        } catch (error) {
            if (!isConnectionError(error)) {
                logger.warn(`[WebSocketWorkerGameRecordStore] loadGameMeta error for ${gameId}:`, error);
            }
            return null;
        }
    }

    async loadGame(gameId: string): Promise<GameRecord | null> {
        const baseUrl = this.getWorkerBaseUrl();
        const url = `${baseUrl}/state?gameId=${encodeURIComponent(gameId)}`;

        try {
            const res = await fetch(url, {
                method: 'GET',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(LOAD_TIMEOUT_MS)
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
            // Handle fetch failures (network errors, timeouts, etc.)
            // This is expected when the WebSocket worker isn't running (e.g., local dev)
            // Return null to trigger KV fallback
            if (!isConnectionError(error)) {
                logger.warn(`[WebSocketWorkerGameRecordStore] loadGame error for ${gameId}:`, error);
            }
            return null;
        }
    }

    async saveGame(gameId: string, gameRecord: GameRecord, expectedLastUpdateAt?: number): Promise<GameRecord> {
        const baseUrl = this.getWorkerBaseUrl();
        const url = `${baseUrl}/state?gameId=${encodeURIComponent(gameId)}`;
        const body = JSON.stringify({
            gameRecord,
            expectedLastUpdateAt
        });

        let lastError: unknown = null;
        for (let attempt = 1; attempt <= SAVE_MAX_RETRIES; attempt++) {
            try {
                const res = await fetch(url, {
                    method: 'PUT',
                    headers: { 'Content-Type': 'application/json' },
                    body,
                    signal: AbortSignal.timeout(SAVE_TIMEOUT_MS)
                });

                if (res.status === 409) {
                    const conflictBody = (await res.json().catch(() => ({}))) as {
                        expectedLastUpdateAt?: number;
                        actualLastUpdateAt?: number;
                    };
                    const err = new Error('Version conflict');
                    (err as any).name = 'RemoteVersionConflict';
                    (err as any).expectedLastUpdateAt =
                        conflictBody.expectedLastUpdateAt ?? expectedLastUpdateAt;
                    (err as any).actualLastUpdateAt = conflictBody.actualLastUpdateAt;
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
            } catch (error) {
                if (error instanceof Error && error.name === 'RemoteVersionConflict') {
                    throw error;
                }
                lastError = error;
                if (isTimeoutError(error) && attempt < SAVE_MAX_RETRIES) {
                    logger.debug(
                        `[WebSocketWorkerGameRecordStore] saveGame timeout attempt ${attempt}/${SAVE_MAX_RETRIES} for ${gameId}, retrying...`
                    );
                    continue;
                }
                break;
            }
        }

        if (isConnectionError(lastError)) {
            const isTimeout = isTimeoutError(lastError);
            const detail = isTimeout
                ? `Save request to game server timed out after ${SAVE_TIMEOUT_MS}ms (tried ${SAVE_MAX_RETRIES} times). The real-time sync service may be unavailable. Please try again.`
                : `Cannot connect to game server: ${lastError instanceof Error ? lastError.message : String(lastError)}`;
            throw new Error(detail);
        }
        throw lastError;
    }

    async deleteGame(gameId: string): Promise<void> {
        const baseUrl = this.getWorkerBaseUrl();
        const url = `${baseUrl}/state?gameId=${encodeURIComponent(gameId)}`;

        try {
            const res = await fetch(url, {
                method: 'DELETE',
                headers: { 'Content-Type': 'application/json' },
                signal: AbortSignal.timeout(LOAD_TIMEOUT_MS)
            });

            if (res.status === 404) return;
            if (!res.ok) {
                const text = await res.text();
                logger.warn(`[WebSocketWorkerGameRecordStore] deleteGame failed (${res.status}): ${text}`);
            }
        } catch (error) {
            // Handle fetch failures silently (worker might not be running)
            // This is expected in local dev when worker isn't started
            if (!isConnectionError(error)) {
                logger.warn(`[WebSocketWorkerGameRecordStore] deleteGame error for ${gameId}:`, error);
            }
        }
    }
}
