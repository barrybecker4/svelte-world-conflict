import type { GameRecord } from '@dnd/game-core/types';
import { logger, getWorkerHttpUrl } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';

function isConnectionError(error: unknown): boolean {
    if (!(error instanceof Error)) return false;
    if (error.name === 'AbortError' || error.message.includes('fetch failed')) return true;
    const cause = (error as { cause?: unknown }).cause;
    if (cause && typeof cause === 'object' && 'code' in cause) {
        const code = (cause as { code?: string }).code;
        return code === 'ECONNREFUSED' || code === 'UND_ERR_SOCKET';
    }
    return false;
}

export class WebSocketWorkerGameRecordStore {
    private readonly timeoutMs = 3000;

    private getWorkerBaseUrl(): string {
        const isLocal = import.meta.env.DEV ?? false;
        return getWorkerHttpUrl(WEBSOCKET_CONFIG, isLocal);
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
            if (!res.ok) return null;
            const data = (await res.json()) as { gameRecord?: GameRecord };
            return data.gameRecord ?? null;
        } catch (error) {
            if (isConnectionError(error)) {
                logger.debug(`[DndGameRecordStore] worker unreachable for ${gameId}, falling back to KV`);
            } else {
                logger.warn(`[DndGameRecordStore] load failed for ${gameId}:`, error);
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
                body: JSON.stringify({ gameRecord, expectedLastUpdateAt }),
                signal: AbortSignal.timeout(this.timeoutMs)
            });

            if (res.status === 409) {
                const err = new Error('Version conflict');
                (err as Error & { name: string }).name = 'RemoteVersionConflict';
                throw err;
            }
            if (!res.ok) throw new Error(`saveGame failed: ${res.status}`);
            const data = (await res.json()) as { lastUpdateAt?: number };
            gameRecord.lastUpdateAt = data.lastUpdateAt ?? Date.now();
            return gameRecord;
        } catch (error) {
            if (error instanceof Error && error.name === 'RemoteVersionConflict') throw error;
            if (isConnectionError(error)) {
                const err = new Error(`Worker unreachable for ${gameId}`);
                (err as Error & { cause?: unknown }).cause = error;
                throw err;
            }
            throw error;
        }
    }

    async deleteGame(gameId: string): Promise<void> {
        const baseUrl = this.getWorkerBaseUrl();
        const url = `${baseUrl}/state?gameId=${encodeURIComponent(gameId)}`;
        await fetch(url, { method: 'DELETE', signal: AbortSignal.timeout(this.timeoutMs) }).catch(() => {});
    }
}
