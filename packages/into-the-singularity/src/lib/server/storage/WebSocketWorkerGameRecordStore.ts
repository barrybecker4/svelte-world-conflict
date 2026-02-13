/**
 * WebSocketWorkerGameRecordStore
 * Provides strongly-consistent game state storage via Durable Objects
 * 
 * This avoids KV's eventual consistency issues for active games.
 * Uses the GameStateStore endpoint in the WebSocket DO.
 */

import type { GameRecord } from '$lib/game/types';
import { logger, getWorkerHttpUrl } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

export class WebSocketWorkerGameRecordStore {
    private readonly timeoutMs = 3000;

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
                signal: AbortSignal.timeout(this.timeoutMs)
            });

            if (res.status === 404) return null;
            if (!res.ok) {
                const text = await res.text();
                logger.warn(`[WebSocketWorkerGameRecordStore] loadGameMeta failed (${res.status}): ${text}`);
                return null;
            }

            const data = await res.json() as { lastUpdateAt?: number };
            return typeof data.lastUpdateAt === 'number' ? { lastUpdateAt: data.lastUpdateAt } : null;
        } catch (error) {
            if (error instanceof Error) {
                const isConnectionError =
                    error.name === 'AbortError' ||
                    error.message.includes('fetch failed') ||
                    error.message.includes('ECONNREFUSED') ||
                    error.message.includes('ENOTFOUND');
                if (!isConnectionError) {
                    logger.warn(`[WebSocketWorkerGameRecordStore] loadGameMeta error for ${gameId}:`, error);
                }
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
                signal: AbortSignal.timeout(this.timeoutMs)
            });

            if (res.status === 404) return null;
            if (!res.ok) {
                const text = await res.text();
                logger.warn(`[WebSocketWorkerGameRecordStore] loadGame failed (${res.status}): ${text}`);
                return null;
            }

            const data = await res.json() as { gameRecord?: GameRecord };
            return data.gameRecord ?? null;
        } catch (error) {
            // Handle fetch failures (network errors, timeouts, etc.)
            // This is expected when the WebSocket worker isn't running (e.g., local dev)
            // Return null to trigger KV fallback
            if (error instanceof Error) {
                // Only log at debug level for common connection errors
                const isConnectionError = 
                    error.name === 'AbortError' || 
                    error.message.includes('fetch failed') ||
                    error.message.includes('ECONNREFUSED') ||
                    error.message.includes('ENOTFOUND');
                
                if (!isConnectionError) {
                    logger.warn(`[WebSocketWorkerGameRecordStore] loadGame error for ${gameId}:`, error);
                }
            }
            return null;
        }
    }

    async saveGame(gameId: string, gameRecord: GameRecord, expectedLastUpdateAt?: number): Promise<GameRecord> {
        const baseUrl = this.getWorkerBaseUrl();
        const url = `${baseUrl}/state?gameId=${encodeURIComponent(gameId)}`;

        try {
            const res = await fetch(url, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    gameRecord,
                    expectedLastUpdateAt
                }),
                signal: AbortSignal.timeout(this.timeoutMs)
            });

            if (res.status === 409) {
                const body = await res.json().catch(() => ({})) as {
                    expectedLastUpdateAt?: number;
                    actualLastUpdateAt?: number;
                };
                // Throw a lightweight error object; GameStorage will translate to VersionConflictError.
                const err = new Error('Version conflict');
                (err as any).name = 'RemoteVersionConflict';
                (err as any).expectedLastUpdateAt = body.expectedLastUpdateAt ?? expectedLastUpdateAt;
                (err as any).actualLastUpdateAt = body.actualLastUpdateAt;
                throw err;
            }

            if (!res.ok) {
                const text = await res.text();
                throw new Error(`[WebSocketWorkerGameRecordStore] saveGame failed (${res.status}): ${text}`);
            }

            const data = await res.json() as { success?: boolean; lastUpdateAt?: number };
            if (!data.lastUpdateAt) {
                throw new Error('[WebSocketWorkerGameRecordStore] saveGame did not return lastUpdateAt');
            }

            // Ensure caller sees the authoritative lastUpdateAt chosen by the DO.
            gameRecord.lastUpdateAt = data.lastUpdateAt;
            return gameRecord;
        } catch (error) {
            // Re-throw version conflicts and other expected errors
            if (error instanceof Error && error.name === 'RemoteVersionConflict') {
                throw error;
            }
            // For fetch failures, wrap and re-throw so caller can handle
            if (error instanceof Error && (
                error.name === 'AbortError' ||
                error.message.includes('fetch failed') ||
                error.message.includes('ECONNREFUSED')
            )) {
                throw new Error(`[WebSocketWorkerGameRecordStore] Cannot connect to worker: ${error.message}`);
            }
            throw error;
        }
    }

    async deleteGame(gameId: string): Promise<void> {
        const baseUrl = this.getWorkerBaseUrl();
        const url = `${baseUrl}/state?gameId=${encodeURIComponent(gameId)}`;

        try {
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
        } catch (error) {
            // Handle fetch failures silently (worker might not be running)
            // This is expected in local dev when worker isn't started
            if (error instanceof Error) {
                const isConnectionError = 
                    error.name === 'AbortError' || 
                    error.message.includes('fetch failed') ||
                    error.message.includes('ECONNREFUSED');
                
                if (!isConnectionError) {
                    logger.warn(`[WebSocketWorkerGameRecordStore] deleteGame error for ${gameId}:`, error);
                }
            }
        }
    }
}
