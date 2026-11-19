import type { GameRecord } from '#lib/game/types.js';
import { logger } from 'multiplayer-framework/shared';
import { RemoteVersionConflictError } from './versionConflict';

const LOG_PREFIX = '[WebSocketWorkerGameRecordStore]';

export async function parseGetStateMetaResponse(res: Response): Promise<{ lastUpdateAt: number } | null> {
    if (res.status === 404) return null;
    if (!res.ok) {
        const text = await res.text();
        logger.warn(`${LOG_PREFIX} loadGameMeta failed (${res.status}): ${text}`);
        return null;
    }
    const data = (await res.json()) as { lastUpdateAt?: number };
    return typeof data.lastUpdateAt === 'number' ? { lastUpdateAt: data.lastUpdateAt } : null;
}

export async function parseGetStateGameRecordResponse(res: Response): Promise<GameRecord | null> {
    if (res.status === 404) return null;
    if (!res.ok) {
        const text = await res.text();
        logger.warn(`${LOG_PREFIX} loadGame failed (${res.status}): ${text}`);
        return null;
    }
    const data = (await res.json()) as { gameRecord?: GameRecord };
    return data.gameRecord ?? null;
}

export async function interpretPutStateSaveResponse(res: Response, expectedLastUpdateAt?: number): Promise<number> {
    if (res.status === 409) {
        const conflictBody = (await res.json().catch(() => ({}))) as {
            expectedLastUpdateAt?: number;
            actualLastUpdateAt?: number;
        };
        throw new RemoteVersionConflictError(
            'Version conflict',
            conflictBody.expectedLastUpdateAt ?? expectedLastUpdateAt,
            conflictBody.actualLastUpdateAt
        );
    }
    if (!res.ok) {
        const text = await res.text();
        throw new Error(`${LOG_PREFIX} saveGame failed (${res.status}): ${text}`);
    }
    const data = (await res.json()) as { success?: boolean; lastUpdateAt?: number };
    if (!data.lastUpdateAt) {
        throw new Error(`${LOG_PREFIX} saveGame did not return lastUpdateAt`);
    }
    return data.lastUpdateAt;
}
