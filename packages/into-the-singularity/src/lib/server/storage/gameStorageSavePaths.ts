import { logger } from 'multiplayer-framework/shared';
import type { GameRecord } from '$lib/game/types';
import type { StoredGameRecord } from './gameRecordSerialization';
import { toStoredGameRecord } from './gameRecordSerialization';
import type { WebSocketWorkerGameRecordStore } from './WebSocketWorkerGameRecordStore';
import { throwIfVersionConflict } from './versionConflict';
import { isConnectionError } from '../networkUtils';
import { isKvFallbackAllowed as defaultIsKvFallbackAllowed, isLocalNodeDev } from '../runtimeUtils';
import { removeFromOpenGamesCache, updateOpenGamesCache } from './OpenGamesCache';
import { itsGameRecordKey } from './gameStorageKeys';

interface KvStorageLike {
    put<T>(key: string, value: T): Promise<void>;
    delete(key: string): Promise<void>;
}

interface SavePathDependencies {
    storage: KvStorageLike;
    remoteStore: WebSocketWorkerGameRecordStore;
    addToActiveRegistry: (gameId: string) => Promise<void>;
    removeFromActiveRegistry: (gameId: string) => Promise<void>;
    recordCompleted: (game: GameRecord) => Promise<void>;
    /** Override for tests; defaults to env-based `isKvFallbackAllowed`. */
    isKvFallbackAllowed?: () => boolean;
}

export async function savePendingGame(deps: SavePathDependencies, game: GameRecord): Promise<void> {
    const stored = toStoredGameRecord(game);
    await deps.storage.put<StoredGameRecord>(itsGameRecordKey(game.gameId), stored);
    await updateOpenGamesCache(game, deps.storage as never);
    try {
        await deps.remoteStore.saveGame(game.gameId, stored as unknown as GameRecord, undefined);
        await deps.remoteStore.addToLobbyRegistry(game.gameId);
    } catch (error) {
        if (!isConnectionError(error)) {
            logger.warn('[GameStorage] Failed to persist PENDING to DO:', error);
        }
    }
}

export async function saveCompletedGame(
    deps: SavePathDependencies,
    game: GameRecord,
    previousStatus: string | undefined
): Promise<void> {
    await deps.removeFromActiveRegistry(game.gameId);
    await deps.storage.put<StoredGameRecord>(itsGameRecordKey(game.gameId), toStoredGameRecord(game));
    await deps.remoteStore.removeFromLobbyRegistry(game.gameId);
    try {
        await deps.remoteStore.deleteGame(game.gameId);
    } catch (error) {
        logger.warn(`[GameStorage] Error deleting from DO for completed game ${game.gameId}:`, error);
    }
    if (previousStatus !== 'COMPLETED') {
        await deps.recordCompleted(game);
    }
}

export async function saveActiveGame(
    deps: SavePathDependencies,
    game: GameRecord,
    expectedLastUpdateAt?: number
): Promise<void> {
    try {
        const stored = toStoredGameRecord(game);
        const saved = await deps.remoteStore.saveGame(
            game.gameId,
            stored as unknown as GameRecord,
            expectedLastUpdateAt
        );
        game.lastUpdateAt = saved.lastUpdateAt;
        await removeFromOpenGamesCache(game.gameId, deps.storage as never);
        await deps.remoteStore.removeFromLobbyRegistry(game.gameId);
        await deps.addToActiveRegistry(game.gameId);
        const key = itsGameRecordKey(game.gameId);
        try {
            // Dual-write: DO is authoritative for reads (tried first), but GET /state often returns 404
            // when the worker is down or misconfigured. Keeping KV in sync lets getGame (and /action)
            // succeed. Open-games list only merges KV rows with status PENDING, so ACTIVE copies are ignored.
            await deps.storage.put<StoredGameRecord>(key, toStoredGameRecord(game));
        } catch (error) {
            logger.error(`[GameStorage] Failed to mirror ACTIVE game to KV for ${game.gameId}:`, error);
            const maybeProcess =
                typeof globalThis !== 'undefined'
                    ? (globalThis as unknown as { process?: { env?: Record<string, string> } }).process
                    : undefined;
            if (isLocalNodeDev() && maybeProcess?.env?.VITEST !== 'true') {
                throw error;
            }
        }
    } catch (error) {
        throwIfVersionConflict(error, game.gameId, expectedLastUpdateAt);
        const allowKvFallback = deps.isKvFallbackAllowed ?? defaultIsKvFallbackAllowed;
        if (!allowKvFallback()) throw error;
        if (isConnectionError(error)) {
            logger.debug(
                `[GameStorage] DO not available for ${game.gameId}, using KV fallback. ` +
                    `Start the websocket worker (npm run dev:websocket) for strongly-consistent storage.`
            );
        } else {
            logger.warn(`[GameStorage] DO save failed for ${game.gameId}, falling back to KV.`, error);
        }
        await deps.storage.put<StoredGameRecord>(itsGameRecordKey(game.gameId), toStoredGameRecord(game));
    }
}
