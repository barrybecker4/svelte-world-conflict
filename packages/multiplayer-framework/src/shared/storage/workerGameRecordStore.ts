import { logger } from '../platform/logger';
import { getWorkerHttpUrl, isLocalDevelopment, type WebSocketConfig } from '../platform/config';

const DEFAULT_TIMEOUT_MS = 3000;

export type WorkerGameRecordStoreOptions = {
    websocketConfig: WebSocketConfig;
    timeoutMs?: number;
    /** Prefer local worker URL. Defaults to Vite DEV / NODE_ENV development when unset. */
    useLocal?: boolean | (() => boolean);
};

export class RemoteVersionConflictError extends Error {
    readonly expectedLastUpdateAt?: number;
    readonly actualLastUpdateAt?: number;

    constructor(expectedLastUpdateAt?: number, actualLastUpdateAt?: number) {
        super('Version conflict');
        this.name = 'RemoteVersionConflict';
        this.expectedLastUpdateAt = expectedLastUpdateAt;
        this.actualLastUpdateAt = actualLastUpdateAt;
    }
}

function resolveUseLocal(config: WebSocketConfig, useLocal?: boolean | (() => boolean)): boolean {
    if (typeof useLocal === 'function') {
        return useLocal();
    }
    if (typeof useLocal === 'boolean') {
        return useLocal;
    }
    const inBrowser = typeof window !== 'undefined';
    const nodeEnv = (globalThis as { process?: { env?: { NODE_ENV?: string } } }).process?.env?.NODE_ENV;
    const inDevServer = !inBrowser && nodeEnv === 'development';
    return !!config.localHost && (isLocalDevelopment() || inDevServer);
}

/**
 * HTTP client for the shared game-state worker (`GET/PUT/DELETE /state?gameId=`).
 */
export class WorkerGameRecordStore<TRecord extends { lastUpdateAt?: number } = { lastUpdateAt?: number }> {
    private readonly timeoutMs: number;
    private readonly websocketConfig: WebSocketConfig;
    private readonly useLocal?: boolean | (() => boolean);

    constructor(options: WorkerGameRecordStoreOptions) {
        this.websocketConfig = options.websocketConfig;
        this.timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
        this.useLocal = options.useLocal;
    }

    private getWorkerBaseUrl(): string {
        return getWorkerHttpUrl(this.websocketConfig, resolveUseLocal(this.websocketConfig, this.useLocal));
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
                logger.warn(`[WorkerGameRecordStore] loadGameMeta failed (${res.status}): ${text}`);
                return null;
            }

            const data = (await res.json()) as { lastUpdateAt?: number };
            return typeof data.lastUpdateAt === 'number' ? data.lastUpdateAt : null;
        } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') {
                logger.warn(`[WorkerGameRecordStore] loadGameMeta timeout for game ${gameId} (worker may be down)`);
            } else {
                logger.warn(`[WorkerGameRecordStore] loadGameMeta fetch failed for game ${gameId}:`, error);
            }
            return null;
        }
    }

    async loadGame(gameId: string): Promise<TRecord | null> {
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
                logger.warn(`[WorkerGameRecordStore] loadGame failed (${res.status}): ${text}`);
                return null;
            }

            const data = (await res.json()) as { gameRecord?: TRecord };
            return data.gameRecord ?? null;
        } catch (error) {
            if (error instanceof Error && error.name === 'AbortError') {
                logger.warn(`[WorkerGameRecordStore] loadGame timeout for game ${gameId} (worker may be down)`);
            } else {
                logger.warn(`[WorkerGameRecordStore] loadGame fetch failed for game ${gameId}:`, error);
            }
            return null;
        }
    }

    async saveGame(gameId: string, gameRecord: TRecord, expectedLastUpdateAt?: number): Promise<TRecord> {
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
                throw new Error(`[WorkerGameRecordStore] saveGame timeout for game ${gameId} (worker may be down)`);
            }
            throw new Error(
                `[WorkerGameRecordStore] saveGame fetch failed for game ${gameId}: ${error instanceof Error ? error.message : String(error)}`
            );
        }

        if (res.status === 409) {
            const body = (await res.json().catch(() => ({}))) as {
                expectedLastUpdateAt?: number;
                actualLastUpdateAt?: number;
            };
            throw new RemoteVersionConflictError(
                body.expectedLastUpdateAt ?? expectedLastUpdateAt,
                body.actualLastUpdateAt
            );
        }

        if (!res.ok) {
            const text = await res.text();
            throw new Error(`[WorkerGameRecordStore] saveGame failed (${res.status}): ${text}`);
        }

        const data = (await res.json()) as { success?: boolean; lastUpdateAt?: number };
        if (!data.lastUpdateAt) {
            throw new Error('[WorkerGameRecordStore] saveGame did not return lastUpdateAt');
        }

        gameRecord.lastUpdateAt = data.lastUpdateAt;
        return gameRecord;
    }

    /** With `delayMs` the record stays readable that long before the worker drops it. */
    async deleteGame(gameId: string, options: { delayMs?: number } = {}): Promise<void> {
        const delayQuery = options.delayMs ? `&delayMs=${options.delayMs}` : '';
        const url = this.stateUrl(gameId) + delayQuery;

        const res = await fetch(url, {
            method: 'DELETE',
            headers: { 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(this.timeoutMs)
        });

        if (res.status === 404) return;
        if (!res.ok) {
            const text = await res.text();
            logger.warn(`[WorkerGameRecordStore] deleteGame failed (${res.status}): ${text}`);
        }
    }
}

/** @deprecated Prefer {@link WorkerGameRecordStore}; alias kept for migration naming. */
export { WorkerGameRecordStore as WebSocketWorkerGameRecordStore };

export function createWorkerGameRecordStore<TRecord extends { lastUpdateAt?: number } = { lastUpdateAt?: number }>(
    options: WorkerGameRecordStoreOptions
): WorkerGameRecordStore<TRecord> {
    return new WorkerGameRecordStore<TRecord>(options);
}
