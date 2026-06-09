import { logger } from 'multiplayer-framework/shared';
import type { GameRecord } from '@dnd/game-core/types';
import { isConnectionError } from '../networkUtils';
import { isKvFallbackAllowed, isLocalNodeDev } from '../runtimeUtils';
import type { KVStorage } from './KVStorage';
import type { WebSocketWorkerGameRecordStore } from './WebSocketWorkerGameRecordStore';
import { WorkerUnreachableError } from './workerErrors';
import { GAME_PREFIX } from './gameStorageConstants';

export function gameIdFromKvKey(key: string): string | null {
    if (!key.startsWith(GAME_PREFIX)) return null;
    const id = key.slice(GAME_PREFIX.length);
    return id.length > 0 ? id : null;
}

function mergeRemoteAndKv(remote: GameRecord, kv: GameRecord): GameRecord {
    const remoteAt = remote.lastUpdateAt ?? 0;
    const kvAt = kv.lastUpdateAt ?? 0;
    return remoteAt >= kvAt ? remote : kv;
}

function canFallbackOnRemoteLoad(error: unknown): boolean {
    return (
        isKvFallbackAllowed() ||
        (isLocalNodeDev() && (isConnectionError(error) || error instanceof WorkerUnreachableError))
    );
}

export async function fetchGameRecord(
    gameId: string,
    kv: KVStorage,
    remote: WebSocketWorkerGameRecordStore
): Promise<GameRecord | null> {
    let remoteRecord: GameRecord | null = null;
    try {
        remoteRecord = await remote.loadGame(gameId);
    } catch (error) {
        if (!canFallbackOnRemoteLoad(error)) throw error;
        logger.warn(`[GameStorage] remote load failed for ${gameId}:`, error);
    }
    const kvRecord = await kv.get<GameRecord>(`${GAME_PREFIX}${gameId}`);
    if (remoteRecord && kvRecord) return mergeRemoteAndKv(remoteRecord, kvRecord);
    return remoteRecord ?? kvRecord;
}
