import type { Fetcher } from '@cloudflare/workers-types';
import { logger } from 'multiplayer-framework/shared';
import type { GameRecord } from '$lib/game/types';
import { toStoredGameRecord } from '$lib/server/storage/gameRecordSerialization';

const DEFAULT_GAME_ROOM_WORKER_URL = 'http://127.0.0.1:8788';
const GAME_ROOM_INTERNAL_ORIGIN = 'https://game-room.internal';
const START_MAX_ATTEMPTS = 3;
const START_RETRY_DELAY_MS = 400;

type GameRoomWorkerEnv = {
    GAME_ROOM_WORKER_URL?: string;
    GAME_ROOM_SERVICE?: Fetcher;
};

function resolveGameRoomWorkerUrl(env?: GameRoomWorkerEnv): string {
    return env?.GAME_ROOM_WORKER_URL?.replace(/\/$/, '') ?? DEFAULT_GAME_ROOM_WORKER_URL;
}

function isLocalWorkerUrl(baseUrl: string): boolean {
    try {
        const { hostname } = new URL(baseUrl);
        return hostname === '127.0.0.1' || hostname === 'localhost';
    } catch {
        return false;
    }
}

function createRoomRequest(path: string, gameId: string, init?: RequestInit): Request {
    const url = `${GAME_ROOM_INTERNAL_ORIGIN}${path}?gameId=${encodeURIComponent(gameId)}`;
    return new Request(url, init);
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

function resolveGameRoomFetch(platform?: App.Platform | null): (request: Request) => Promise<Response> {
    const env = platform?.env as GameRoomWorkerEnv | undefined;
    const baseUrl = resolveGameRoomWorkerUrl(env);
    const useServiceBinding = !!env?.GAME_ROOM_SERVICE && !isLocalWorkerUrl(baseUrl);

    if (useServiceBinding) {
        const service = env!.GAME_ROOM_SERVICE!;
        return (request) =>
            service.fetch(request as unknown as Parameters<Fetcher['fetch']>[0]) as unknown as Promise<Response>;
    }

    return async (request) => {
        const url = new URL(request.url);
        return fetch(`${baseUrl}${url.pathname}${url.search}`, await roomRequestToHttpInit(request));
    };
}

function sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}

function isRetriableRoomStartStatus(status: number): boolean {
    return status === 503 || status === 502 || status === 504;
}

async function gameRoomFetch(
    gameId: string,
    path: string,
    init: RequestInit,
    platform?: App.Platform | null
): Promise<Response> {
    const roomFetch = resolveGameRoomFetch(platform);
    return roomFetch(createRoomRequest(path, gameId, init));
}

function isGameRoomUnreachable(error: unknown): boolean {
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

export async function startGameRoom(game: GameRecord, platform?: App.Platform | null): Promise<void> {
    const gameId = game.gameId;
    const init: RequestInit = {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ gameRecord: toStoredGameRecord(game) }),
        signal: AbortSignal.timeout(8000)
    };

    let lastError: Error | null = null;
    for (let attempt = 1; attempt <= START_MAX_ATTEMPTS; attempt++) {
        const response = await gameRoomFetch(gameId, '/start', init, platform);
        if (response.ok) {
            return;
        }

        const text = await response.text().catch(() => '');
        lastError = new Error(`GameRoom start failed (${response.status}): ${text}`);

        if (isRetriableRoomStartStatus(response.status) && attempt < START_MAX_ATTEMPTS) {
            logger.debug(
                `[gameRoomClient] GameRoom start retry ${attempt}/${START_MAX_ATTEMPTS} for ${gameId} (${response.status})`
            );
            await sleep(START_RETRY_DELAY_MS * attempt);
            continue;
        }

        throw lastError;
    }

    throw lastError ?? new Error(`GameRoom start failed for ${gameId}`);
}

/** Start room when available; returns false if worker/DO is unreachable or start fails. */
export async function tryStartGameRoom(game: GameRecord, platform?: App.Platform | null): Promise<boolean> {
    try {
        await startGameRoom(game, platform);
        return true;
    } catch (error) {
        if (isGameRoomUnreachable(error)) {
            logger.warn(`[gameRoomClient] GameRoom unreachable for ${game.gameId}; simulation will not advance`);
            return false;
        }
        logger.warn(`[gameRoomClient] GameRoom start failed for ${game.gameId}:`, error);
        return false;
    }
}

export async function stopGameRoom(gameId: string, platform?: App.Platform | null): Promise<void> {
    try {
        const response = await gameRoomFetch(
            gameId,
            '/stop',
            { method: 'POST', signal: AbortSignal.timeout(3000) },
            platform
        );
        if (!response.ok && response.status !== 404) {
            const text = await response.text().catch(() => '');
            logger.warn(`[gameRoomClient] GameRoom stop failed (${response.status}) for ${gameId}: ${text}`);
        }
    } catch (error) {
        logger.warn(`[gameRoomClient] GameRoom stop error for ${gameId}:`, error);
    }
}

export function scheduleStopGameRoom(gameId: string, platform?: App.Platform | null): void {
    if (!platform) return;
    const waitUntil = platform.context?.waitUntil?.bind(platform.context);
    const promise = stopGameRoom(gameId, platform);
    if (waitUntil) {
        waitUntil(promise);
    } else {
        void promise;
    }
}

export async function notifyGameRoom(gameId: string, platform?: App.Platform | null): Promise<void> {
    try {
        await gameRoomFetch(
            gameId,
            '/notify',
            { method: 'POST', signal: AbortSignal.timeout(2000) },
            platform
        );
    } catch (error) {
        logger.debug(`[gameRoomClient] notify failed for ${gameId}:`, error);
    }
}
