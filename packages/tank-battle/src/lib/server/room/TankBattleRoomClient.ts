import type { Fetcher } from '@cloudflare/workers-types';
import type { GameRecord } from '$lib/server/storage/types';

const ROOM_INTERNAL_ORIGIN = 'https://tank-battle-room.internal';

type RoomWorkerEnv = {
    ROOM_WORKER_URL?: string;
    TANK_BATTLE_ROOM_SERVICE?: Fetcher;
};

export function resolveRoomWorkerFetch(
    platform?: App.Platform
): (request: Request) => Promise<Response> {
    const env = platform?.env as RoomWorkerEnv | undefined;

    if (env?.TANK_BATTLE_ROOM_SERVICE) {
        const service = env.TANK_BATTLE_ROOM_SERVICE;
        return (request) =>
            service.fetch(request as unknown as Parameters<Fetcher['fetch']>[0]) as unknown as Promise<Response>;
    }

    const baseUrl = env?.ROOM_WORKER_URL?.replace(/\/$/, '') ?? 'http://127.0.0.1:8789';
    return (request) => {
        const url = new URL(request.url);
        return fetch(new Request(`${baseUrl}${url.pathname}${url.search}`, request));
    };
}

function createRoomRequest(path: string, init?: RequestInit): Request {
    return new Request(`${ROOM_INTERNAL_ORIGIN}${path}`, init);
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

export class TankBattleRoomClient {
    private readonly roomFetch: (request: Request) => Promise<Response>;

    constructor(platform?: App.Platform) {
        this.roomFetch = resolveRoomWorkerFetch(platform);
    }

    static create(platform?: App.Platform): TankBattleRoomClient {
        return new TankBattleRoomClient(platform);
    }

    async start(gameRecord: GameRecord): Promise<void> {
        const response = await this.roomFetch(
            createRoomRequest(`/start?gameId=${encodeURIComponent(gameRecord.gameId)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ gameRecord }),
                signal: AbortSignal.timeout(5000)
            })
        );

        if (!response.ok) {
            const text = await response.text().catch(() => '');
            throw new Error(`TankBattleRoom start failed (${response.status}): ${text}`);
        }
    }

    /** Start room when available; returns false if worker is down (game can still exist in KV). */
    async tryStart(gameRecord: GameRecord): Promise<boolean> {
        try {
            await this.start(gameRecord);
            return true;
        } catch (error) {
            if (isRoomWorkerUnreachable(error)) return false;
            throw error;
        }
    }

    async loadGame(gameId: string): Promise<GameRecord | null> {
        try {
            const response = await this.roomFetch(
                createRoomRequest(`/state?gameId=${encodeURIComponent(gameId)}`, {
                    signal: AbortSignal.timeout(3000)
                })
            );

            if (response.status === 404) return null;
            if (!response.ok) {
                const text = await response.text().catch(() => '');
                throw new Error(`TankBattleRoom load failed (${response.status}): ${text}`);
            }

            const data = (await response.json()) as { gameRecord?: GameRecord };
            return data.gameRecord ?? null;
        } catch (error) {
            if (isRoomWorkerUnreachable(error)) return null;
            throw error;
        }
    }

    async stop(gameId: string): Promise<void> {
        const response = await this.roomFetch(
            createRoomRequest(`/stop?gameId=${encodeURIComponent(gameId)}`, {
                method: 'POST',
                signal: AbortSignal.timeout(3000)
            })
        );

        if (!response.ok && response.status !== 404) {
            const text = await response.text().catch(() => '');
            throw new Error(`TankBattleRoom stop failed (${response.status}): ${text}`);
        }
    }

    async sendInput(gameId: string, slotIndex: number, input: Record<string, boolean>): Promise<void> {
        const response = await this.roomFetch(
            createRoomRequest(`/input?gameId=${encodeURIComponent(gameId)}`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ slotIndex, input }),
                signal: AbortSignal.timeout(3000)
            })
        );

        if (!response.ok) {
            const text = await response.text().catch(() => '');
            throw new Error(`TankBattleRoom input failed (${response.status}): ${text}`);
        }
    }
}
