import { logger } from 'multiplayer-framework/shared';
import type { GameRecord } from '#lib/game/types.js';
import type { StoredGameRecord } from './gameRecordSerialization';
import { toStoredGameRecord } from './gameRecordSerialization';
import type { WebSocketWorkerGameRecordStore } from './WebSocketWorkerGameRecordStore';
import { throwIfVersionConflict } from './versionConflict';
import { isConnectionError } from '../networkUtils';
import { removeFromOpenGamesCache, updateOpenGamesCache } from './OpenGamesCache';
import { itsGameRecordKey } from './gameStorageKeys';

const KV_MIRROR_MIN_INTERVAL_MS = 30_000;
const lastKvMirrorAtByGame = new Map<string, number>();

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
}

export async function savePendingGame(deps: SavePathDependencies, game: GameRecord, expectedLastUpdateAt?: number): Promise<void> {
    const stored = toStoredGameRecord(game);
    try {
        const saved = await deps.remoteStore.saveGame(game.gameId, stored as unknown as GameRecord, expectedLastUpdateAt);
        stored.lastUpdateAt = game.lastUpdateAt = saved.lastUpdateAt;
    } catch (error) {
        throwIfVersionConflict(error, game.gameId, expectedLastUpdateAt);
        if (expectedLastUpdateAt !== undefined) throw error;
        logger.warn('[GameStorage] Failed to persist PENDING to DO:', error);
    }
    await deps.storage.put<StoredGameRecord>(itsGameRecordKey(game.gameId), stored);
    await updateOpenGamesCache(game, deps.storage as never);
    try {
        await deps.remoteStore.addToLobbyRegistry(game.gameId);
    } catch (error) {
        if (!isConnectionError(error)) {
            logger.warn('[GameStorage] Failed to add to lobby registry:', error);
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
    } catch (error) {
        throwIfVersionConflict(error, game.gameId, expectedLastUpdateAt);
        throw error;
    }
    await syncKvBookkeepingBestEffort(deps, game);
}

/**
 * The DO is authoritative for ACTIVE games. KV only holds a fallback mirror plus registries, and KV
 * rejects rapid writes to one key (429), so these must never fail a save and are throttled per game.
 */
async function syncKvBookkeepingBestEffort(deps: SavePathDependencies, game: GameRecord): Promise<void> {
    const now = Date.now();
    const lastMirrorAt = lastKvMirrorAtByGame.get(game.gameId);
    if (lastMirrorAt !== undefined && now - lastMirrorAt < KV_MIRROR_MIN_INTERVAL_MS) return;
    lastKvMirrorAtByGame.set(game.gameId, now);
    try {
        await deps.storage.put<StoredGameRecord>(itsGameRecordKey(game.gameId), toStoredGameRecord(game));
        await removeFromOpenGamesCache(game.gameId, deps.storage as never);
        await deps.remoteStore.removeFromLobbyRegistry(game.gameId);
        await deps.addToActiveRegistry(game.gameId);
    } catch (error) {
        logger.warn(`[GameStorage] KV bookkeeping failed for active game ${game.gameId} (non-fatal):`, error);
    }
}
