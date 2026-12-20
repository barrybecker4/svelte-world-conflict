import type { GameRecord } from '@dnd/game-core/types';
import { logger, getWorkerHttpUrl } from 'multiplayer-framework/shared';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { getMultiplayerWorkerUrl } from '../websocket/notifyUrls';
import { isConnectionError } from '../networkUtils';
import { WorkerLoadFailedError, WorkerUnreachableError } from './workerErrors';

export class WebSocketWorkerGameRecordStore {
    private readonly timeoutMs = 3000;

    constructor(private readonly platform?: App.Platform) {}

    private getWorkerBaseUrl(): string {
        if (this.platform?.env) {
            return getMultiplayerWorkerUrl(this.platform.env);
        }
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
            if (!res.ok) throw new WorkerLoadFailedError(gameId, res.status);
            const data = (await res.json()) as { gameRecord?: GameRecord };
            return data.gameRecord ?? null;
        } catch (error) {
            if (error instanceof WorkerLoadFailedError) throw error;
            if (isConnectionError(error)) {
                throw new WorkerUnreachableError(gameId, error);
            }
            logger.warn(`[DndGameRecordStore] load failed for ${gameId}:`, error);
            throw error;
        }
    }

    async saveGame(gameId: string, gameRecord: GameRecord, expectedLastUpdateAt?: number): Promise<GameRecord> {
        const baseUrl = this.getWorkerBaseUrl();
        const url = `${baseUrl}/state?gameId=${encodeURIComponent(gameId)}`;

        let res: Response;
        try {
            res = await fetch(url, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ gameRecord, expectedLastUpdateAt }),
                signal: AbortSignal.timeout(this.timeoutMs)
            });
        } catch (error) {
            if (isConnectionError(error)) {
                throw new WorkerUnreachableError(gameId, error);
            }
            throw error;
        }

        if (res.status === 409) {
            const err = new Error('Version conflict');
            (err as Error & { name: string }).name = 'RemoteVersionConflict';
            throw err;
        }
        if (!res.ok) throw new Error(`saveGame failed: ${res.status}`);
        const data = (await res.json()) as { lastUpdateAt?: number };
        gameRecord.lastUpdateAt = data.lastUpdateAt ?? Date.now();
        return gameRecord;
    }

    async deleteGame(gameId: string): Promise<void> {
        const baseUrl = this.getWorkerBaseUrl();
        const url = `${baseUrl}/state?gameId=${encodeURIComponent(gameId)}`;
        try {
            const res = await fetch(url, { method: 'DELETE', signal: AbortSignal.timeout(this.timeoutMs) });
            if (!res.ok) {
                logger.warn(`[DndGameRecordStore] delete failed for ${gameId}: ${res.status}`);
            }
        } catch (error) {
            if (isConnectionError(error)) {
                logger.debug(`[DndGameRecordStore] worker unreachable for delete ${gameId}`);
            } else {
                logger.warn(`[DndGameRecordStore] delete error for ${gameId}:`, error);
            }
        }
    }
}
