/**
 * Tick Room Pages Client — Pages-side HTTP to a Tick Room Host worker.
 */

import type { PlatformWithEnv } from '../storage/createKvStorageFromBinding';

export type TickRoomPagesGameRecord = {
    gameId: string;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    lastUpdateAt: number;
    gameState?: unknown;
};

export type TickRoomPagesClientConfig = {
    platform?: PlatformWithEnv | null;
    internalOrigin: string;
    serviceBindingEnvKey: string;
    localBaseUrlEnvKey?: string;
    localBaseUrlDefault: string;
    errorLabel: string;
};

type RoomWorkerEnv = {
    ROOM_WORKER_URL?: string;
    [key: string]: unknown;
};

type FetcherLike = {
    fetch: (request: Request) => Promise<Response>;
};

function resolveRoomWorkerBaseUrl(env: RoomWorkerEnv | undefined, config: TickRoomPagesClientConfig): string {
    const key = config.localBaseUrlEnvKey ?? 'ROOM_WORKER_URL';
    const fromEnv = env?.[key];
    const raw = typeof fromEnv === 'string' ? fromEnv : config.localBaseUrlDefault;
    return raw.replace(/\/$/, '');
}

function isLocalRoomWorkerUrl(baseUrl: string): boolean {
    try {
        const { hostname } = new URL(baseUrl);
        return hostname === '127.0.0.1' || hostname === 'localhost';
    } catch {
        return false;
    }
}

async function roomRequestToHttpInit(request: Request): Promise<RequestInit> {
    const init: RequestInit = {
        method: request.method,
        headers: request.headers,
        signal: request.signal
    };
    if (request.method !== 'GET' && request.method !== 'HEAD') {
        init.body = await request.text();
    }
    return init;
}

export function isRoomWorkerUnreachable(error: unknown): boolean {
    if (!(error instanceof Error)) return false;
    const message = error.message.toLowerCase();
    return (
        message.includes('fetch failed') ||
        message.includes('econnrefused') ||
        message.includes('network') ||
        message.includes('timed out') ||
        message.includes('timeout')
    );
}

function resolveRoomWorkerFetch(config: TickRoomPagesClientConfig): (request: Request) => Promise<Response> {
    const env = config.platform?.env as RoomWorkerEnv | undefined;
    const baseUrl = resolveRoomWorkerBaseUrl(env, config);
    const binding = env?.[config.serviceBindingEnvKey] as FetcherLike | undefined;
    const useServiceBinding = !!binding && !isLocalRoomWorkerUrl(baseUrl);

    if (useServiceBinding && binding) {
        return request => binding.fetch(request);
    }

    return async request => {
        const url = new URL(request.url);
        return fetch(`${baseUrl}${url.pathname}${url.search}`, await roomRequestToHttpInit(request));
    };
}

export interface TickRoomPagesClient<TRecord extends TickRoomPagesGameRecord = TickRoomPagesGameRecord> {
    start(gameRecord: TRecord): Promise<void>;
    tryStart(gameRecord: TRecord): Promise<boolean>;
    loadGame(gameId: string): Promise<TRecord | null>;
    stop(gameId: string): Promise<void>;
    resign(gameId: string, slotIndex: number): Promise<void>;
    /** Push `rematchCreated` to every socket still connected to the finished room. */
    notifyRematch(gameId: string, rematchGameId: string): Promise<void>;
}

export function createTickRoomPagesClient<TRecord extends TickRoomPagesGameRecord = TickRoomPagesGameRecord>(
    config: TickRoomPagesClientConfig
): TickRoomPagesClient<TRecord> {
    const roomFetch = resolveRoomWorkerFetch(config);
    const { internalOrigin, errorLabel } = config;

    function createRoomRequest(path: string, init?: RequestInit): Request {
        return new Request(`${internalOrigin}${path}`, init);
    }

    async function start(gameRecord: TRecord): Promise<void> {
        const response = await roomFetch(
            createRoomRequest(`/start?gameId=${encodeURIComponent(gameRecord.gameId)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ gameRecord }),
                signal: AbortSignal.timeout(5000)
            })
        );

        if (!response.ok) {
            const text = await response.text().catch(() => '');
            throw new Error(`${errorLabel} start failed (${response.status}): ${text}`);
        }
    }

    async function tryStart(gameRecord: TRecord): Promise<boolean> {
        try {
            await start(gameRecord);
            return true;
        } catch (error) {
            if (isRoomWorkerUnreachable(error)) return false;
            throw error;
        }
    }

    async function loadGame(gameId: string): Promise<TRecord | null> {
        try {
            const response = await roomFetch(
                createRoomRequest(`/state?gameId=${encodeURIComponent(gameId)}`, {
                    signal: AbortSignal.timeout(3000)
                })
            );

            if (response.status === 404) return null;
            if (!response.ok) {
                const text = await response.text().catch(() => '');
                throw new Error(`${errorLabel} load failed (${response.status}): ${text}`);
            }

            const data = (await response.json()) as { gameRecord?: TRecord | null };
            return data.gameRecord ?? null;
        } catch (error) {
            if (isRoomWorkerUnreachable(error)) return null;
            throw error;
        }
    }

    async function stop(gameId: string): Promise<void> {
        const response = await roomFetch(
            createRoomRequest(`/stop?gameId=${encodeURIComponent(gameId)}`, {
                method: 'POST',
                signal: AbortSignal.timeout(3000)
            })
        );

        if (!response.ok && response.status !== 404) {
            const text = await response.text().catch(() => '');
            throw new Error(`${errorLabel} stop failed (${response.status}): ${text}`);
        }
    }

    async function resign(gameId: string, slotIndex: number): Promise<void> {
        const response = await roomFetch(
            createRoomRequest(`/resign?gameId=${encodeURIComponent(gameId)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ slotIndex }),
                signal: AbortSignal.timeout(5000)
            })
        );

        if (!response.ok) {
            const text = await response.text().catch(() => '');
            throw new Error(`${errorLabel} resign failed (${response.status}): ${text}`);
        }
    }

    async function notifyRematch(gameId: string, rematchGameId: string): Promise<void> {
        const response = await roomFetch(
            createRoomRequest(`/rematch?gameId=${encodeURIComponent(gameId)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ rematchGameId }),
                signal: AbortSignal.timeout(5000)
            })
        );

        if (!response.ok) {
            const text = await response.text().catch(() => '');
            throw new Error(`${errorLabel} rematch notify failed (${response.status}): ${text}`);
        }
    }

    return { start, tryStart, loadGame, stop, resign, notifyRematch };
}
