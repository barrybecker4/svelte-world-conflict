import type { Fetcher } from '@cloudflare/workers-types';
import { json } from '@sveltejs/kit';
import { logger } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/game/types.js';
import { toStoredGameRecord } from '#lib/server/storage/gameRecordSerialization.js';
import { isLocalNodeDev } from '#lib/server/runtimeUtils.js';
import type { ActionRequestBody } from './activeGameMutations/applyPlayerAction';
import type { ProposalPostBody } from './activeGameMutations/applyProposal';
import type { PlayerEventBody } from './activeGameMutations/applyPlayerEvent';

const DEFAULT_GAME_ROOM_WORKER_URL = 'http://127.0.0.1:8791';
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

export function resolveGameRoomFetch(platform?: App.Platform | null): (request: Request) => Promise<Response> {
    const env = platform?.env as GameRoomWorkerEnv | undefined;
    const baseUrl = resolveGameRoomWorkerUrl(env);
    const useServiceBinding = !!env?.GAME_ROOM_SERVICE && !isLocalWorkerUrl(baseUrl);

    if (useServiceBinding) {
        const service = env!.GAME_ROOM_SERVICE!;
        return request =>
            service.fetch(request as unknown as Parameters<Fetcher['fetch']>[0]) as unknown as Promise<Response>;
    }

    return async request => {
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

export function isGameRoomUnreachable(error: unknown): boolean {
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

export class GameRoomClient {
    private readonly roomFetch: (request: Request) => Promise<Response>;
    private readonly workerBaseUrl: string;

    constructor(platform?: App.Platform | null) {
        const env = platform?.env as GameRoomWorkerEnv | undefined;
        this.workerBaseUrl = resolveGameRoomWorkerUrl(env);
        this.roomFetch = resolveGameRoomFetch(platform);
    }

    static create(platform?: App.Platform | null): GameRoomClient {
        return new GameRoomClient(platform);
    }

    private async postJson(gameId: string, path: string, body: unknown, timeoutMs: number): Promise<Response> {
        return this.roomFetch(
            createRoomRequest(path, gameId, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
                signal: AbortSignal.timeout(timeoutMs)
            })
        );
    }

    async start(game: GameRecord): Promise<void> {
        const gameId = game.gameId;
        const init: RequestInit = {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ gameRecord: toStoredGameRecord(game) }),
            signal: AbortSignal.timeout(8000)
        };

        let lastError: Error | null = null;
        for (let attempt = 1; attempt <= START_MAX_ATTEMPTS; attempt++) {
            const response = await this.roomFetch(createRoomRequest('/start', gameId, init));
            if (response.ok) {
                return;
            }

            const text = await response.text().catch(() => '');
            lastError = new Error(formatRoomHttpFailure(response.status, text, this.workerBaseUrl));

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

    async tryStart(game: GameRecord): Promise<boolean> {
        try {
            await this.start(game);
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

    async stop(gameId: string): Promise<void> {
        const response = await this.roomFetch(
            createRoomRequest('/stop', gameId, { method: 'POST', signal: AbortSignal.timeout(3000) })
        );
        if (!response.ok && response.status !== 404) {
            const text = await response.text().catch(() => '');
            logger.warn(`[gameRoomClient] GameRoom stop failed (${response.status}) for ${gameId}: ${text}`);
        }
    }

    forwardAction(gameId: string, body: ActionRequestBody): Promise<Response> {
        return this.postJson(gameId, '/action', body, 15000);
    }

    forwardProposal(gameId: string, body: ProposalPostBody): Promise<Response> {
        return this.postJson(gameId, '/proposal', body, 15000);
    }

    forwardPlayerEvent(gameId: string, body: PlayerEventBody): Promise<Response> {
        return this.postJson(gameId, '/player-event', body, 8000);
    }
}

export async function passthroughRoomResponse(roomResponse: Response): Promise<Response> {
    const text = await roomResponse.text();
    try {
        const body = text ? JSON.parse(text) : {};
        return json(body, { status: roomResponse.status });
    } catch {
        return json({ error: text || 'GameRoom error' }, { status: roomResponse.status });
    }
}

export function gameRoomUnavailableResponse(): Response {
    return json(
        {
            error: 'Game room unavailable',
            ...(isLocalNodeDev()
                ? {
                      hint: 'Run npm run dev -w into-the-singularity (WebSocket worker + GameRoom on 8791). For stack only: npm run dev:wrangler -w into-the-singularity.'
                  }
                : {})
        },
        { status: 503 }
    );
}

export async function forwardActiveMutation(
    platform: App.Platform,
    gameId: string,
    forward: (client: GameRoomClient) => Promise<Response>
): Promise<Response> {
    try {
        const client = GameRoomClient.create(platform);
        const roomResponse = await forward(client);
        return passthroughRoomResponse(roomResponse);
    } catch (error) {
        if (isGameRoomUnreachable(error)) {
            return gameRoomUnavailableResponse();
        }
        throw error;
    }
}

export async function startGameRoom(game: GameRecord, platform?: App.Platform | null): Promise<void> {
    await GameRoomClient.create(platform).start(game);
}

export async function tryStartGameRoom(game: GameRecord, platform?: App.Platform | null): Promise<boolean> {
    return GameRoomClient.create(platform).tryStart(game);
}

export async function stopGameRoom(gameId: string, platform?: App.Platform | null): Promise<void> {
    try {
        await GameRoomClient.create(platform).stop(gameId);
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

function formatRoomHttpFailure(status: number, body: string, workerBaseUrl: string): string {
    const trimmed = body.trim();
    const looksLikeHtml =
        trimmed.startsWith('<!') ||
        trimmed.toLowerCase().startsWith('<html') ||
        trimmed.toLowerCase().includes('<!doctype html');
    if (looksLikeHtml) {
        return (
            `GameRoom start failed (${status}): received HTML instead of JSON from ${workerBaseUrl}. ` +
            'Another app may be using that port, or the GameRoom worker is not running. ' +
            'Run: npm run dev -w into-the-singularity (starts the GameRoom worker on port 8791).'
        );
    }
    if (trimmed.length > 300) {
        return `GameRoom start failed (${status}): ${trimmed.slice(0, 300)}…`;
    }
    return trimmed ? `GameRoom start failed (${status}): ${trimmed}` : `GameRoom start failed (${status})`;
}
