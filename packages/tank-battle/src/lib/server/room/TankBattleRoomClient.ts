import type { GameRecord } from '$lib/server/storage/types';

function resolveRoomWorkerUrl(platform?: App.Platform): string {
    const env = platform?.env as { ROOM_WORKER_URL?: string } | undefined;
    if (env?.ROOM_WORKER_URL) return env.ROOM_WORKER_URL.replace(/\/$/, '');
    return 'http://127.0.0.1:8789';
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
    private readonly baseUrl: string;

    constructor(platform?: App.Platform) {
        this.baseUrl = resolveRoomWorkerUrl(platform);
    }

    static create(platform?: App.Platform): TankBattleRoomClient {
        return new TankBattleRoomClient(platform);
    }

    async start(gameRecord: GameRecord): Promise<void> {
        const response = await fetch(`${this.baseUrl}/start?gameId=${encodeURIComponent(gameRecord.gameId)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ gameRecord }),
            signal: AbortSignal.timeout(5000)
        });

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
            const response = await fetch(`${this.baseUrl}/state?gameId=${encodeURIComponent(gameId)}`, {
                signal: AbortSignal.timeout(3000)
            });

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
        const response = await fetch(`${this.baseUrl}/stop?gameId=${encodeURIComponent(gameId)}`, {
            method: 'POST',
            signal: AbortSignal.timeout(3000)
        });

        if (!response.ok && response.status !== 404) {
            const text = await response.text().catch(() => '');
            throw new Error(`TankBattleRoom stop failed (${response.status}): ${text}`);
        }
    }

    async sendInput(gameId: string, slotIndex: number, input: Record<string, boolean>): Promise<void> {
        const response = await fetch(`${this.baseUrl}/input?gameId=${encodeURIComponent(gameId)}`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ slotIndex, input }),
            signal: AbortSignal.timeout(3000)
        });

        if (!response.ok) {
            const text = await response.text().catch(() => '');
            throw new Error(`TankBattleRoom input failed (${response.status}): ${text}`);
        }
    }
}
