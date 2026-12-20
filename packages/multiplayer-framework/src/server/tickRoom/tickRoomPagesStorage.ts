/**
 * Tick Room Pages Storage — hybrid PENDING/ACTIVE/COMPLETED persistence for arena Games.
 * PENDING + activation: Shared game-state store authoritative; KV backup (ADR 0015).
 */

import {
    assertPendingVersionUnchanged,
    bumpPendingLastUpdateAt,
    logger,
    persistPendingLobbyRecord,
    VersionConflictError,
    withPendingGameSaveLock
} from '../../shared';
import type { StorageAdapter } from '../storage/StorageAdapter';
import type { TickRoomPagesClient, TickRoomPagesGameRecord } from './tickRoomPagesClient';

export type TickRoomPagesOnAfterSave<TRecord extends TickRoomPagesGameRecord> = (
    game: TRecord,
    previousStatus?: TRecord['status']
) => void | Promise<void>;

export type TickRoomPagesRemoteStorePort<TRecord extends TickRoomPagesGameRecord = TickRoomPagesGameRecord> = {
    deleteGame(gameId: string): Promise<void>;
    saveGame(gameId: string, game: TRecord, expectedLastUpdateAt?: number): Promise<TRecord | void>;
    loadGame(gameId: string): Promise<TRecord | null>;
};

export type TickRoomPagesStorageConfig<TRecord extends TickRoomPagesGameRecord> = {
    kv: StorageAdapter;
    keyPrefix: string;
    roomClient: TickRoomPagesClient<TRecord>;
    remoteStore: TickRoomPagesRemoteStorePort<TRecord>;
    /** Appended to the warn log when tryStart returns false. */
    offlineHint: string;
    onAfterSave?: TickRoomPagesOnAfterSave<TRecord>;
    /**
     * When true, ACTIVE saves are KV-only (no shared-store write, no room tryStart).
     * Used for browser-authoritative solo / solo+AI matches.
     */
    isLocalActive?: (game: TRecord) => boolean;
};

export interface TickRoomPagesStorage<TRecord extends TickRoomPagesGameRecord> {
    saveGame(game: TRecord, expectedLastUpdateAt?: number): Promise<void>;
    loadGame(gameId: string, options?: { preferKv?: boolean; preferRoom?: boolean }): Promise<TRecord | null>;
    loadPendingGame(gameId: string): Promise<TRecord | null>;
    loadGameFromKvForTicks(gameId: string): Promise<TRecord | null>;
    loadFromKv(gameId: string): Promise<TRecord | null>;
    ensureRoomStarted(gameId: string): Promise<boolean>;
    isRoomSimulating(gameId: string): Promise<boolean>;
    saveActiveGameToKv(game: TRecord, expectedLastUpdateAt?: number): Promise<void>;
}

/** Merge KV + Shared store + Tick Room for authoritative reads (ADR 0015). */
export function mergeTickRoomLoadRecords<TRecord extends TickRoomPagesGameRecord>(
    kvRecord: TRecord | null,
    remoteRecord: TRecord | null,
    roomRecord: TRecord | null,
    preferRoom: boolean
): TRecord | null {
    if (kvRecord?.status === 'COMPLETED') {
        return kvRecord;
    }

    if (remoteRecord?.status === 'COMPLETED') {
        return remoteRecord;
    }

    // Prefer in-sim finished ACTIVE (room may still be ACTIVE until finishGame persists COMPLETED).
    const finishedActive = [roomRecord, remoteRecord, kvRecord].find(
        r =>
            r?.status === 'ACTIVE' &&
            r.gameState &&
            typeof r.gameState === 'object' &&
            'phase' in r.gameState &&
            (r.gameState as { phase?: string }).phase === 'finished'
    );
    if (finishedActive) {
        // Rematch links rematchGameId on Pages/KV (or remote); room snapshots omit it.
        const rematchGameId =
            (kvRecord as { rematchGameId?: string } | null)?.rematchGameId ??
            (remoteRecord as { rematchGameId?: string } | null)?.rematchGameId ??
            (finishedActive as { rematchGameId?: string }).rematchGameId;
        if (rematchGameId && !(finishedActive as { rematchGameId?: string }).rematchGameId) {
            return { ...finishedActive, rematchGameId } as TRecord;
        }
        return finishedActive;
    }

    if (roomRecord?.status === 'ACTIVE') {
        return roomRecord;
    }

    if (remoteRecord?.status === 'ACTIVE') {
        return remoteRecord;
    }

    if (kvRecord?.status === 'ACTIVE') {
        if (preferRoom && roomRecord) {
            return roomRecord;
        }
        return kvRecord;
    }

    if (kvRecord?.status === 'PENDING' && remoteRecord?.status === 'PENDING') {
        if (remoteRecord.lastUpdateAt > kvRecord.lastUpdateAt) {
            return remoteRecord;
        }
        if (kvRecord.lastUpdateAt > remoteRecord.lastUpdateAt) {
            return kvRecord;
        }
        return remoteRecord;
    }

    if (remoteRecord?.status === 'PENDING') {
        return remoteRecord;
    }

    if (kvRecord?.status === 'PENDING') {
        return kvRecord;
    }

    return roomRecord ?? remoteRecord ?? kvRecord;
}

/** Match is over on this record — the room snapshot is no longer authoritative. */
export function isTerminalMatchRecord(record: TickRoomPagesGameRecord | null): boolean {
    if (!record) return false;
    if (record.status === 'COMPLETED') return true;
    const state = record.gameState;
    return (
        !!state &&
        typeof state === 'object' &&
        'phase' in state &&
        (state as { phase?: string }).phase === 'finished'
    );
}

export function createTickRoomPagesStorage<TRecord extends TickRoomPagesGameRecord>(
    config: TickRoomPagesStorageConfig<TRecord>
): TickRoomPagesStorage<TRecord> {
    const { kv, keyPrefix, roomClient, remoteStore, offlineHint, onAfterSave, isLocalActive } = config;

    function gameKey(gameId: string): string {
        return `${keyPrefix}${gameId}`;
    }

    function isLocal(game: TRecord): boolean {
        return isLocalActive?.(game) === true;
    }

    async function loadFromKv(gameId: string): Promise<TRecord | null> {
        return kv.get<TRecord>(gameKey(gameId));
    }

    async function loadRemoteSafe(gameId: string): Promise<TRecord | null> {
        try {
            return await remoteStore.loadGame(gameId);
        } catch (error) {
            logger.warn(`[TickRoomPagesStorage] remote load failed for ${gameId}:`, error);
            return null;
        }
    }

    async function loadRoomSafe(gameId: string): Promise<TRecord | null> {
        try {
            return await roomClient.loadGame(gameId);
        } catch (error) {
            logger.warn(`[TickRoomPagesStorage] room load failed for ${gameId}:`, error);
            return null;
        }
    }

    async function saveRemoteBestEffort(
        game: TRecord,
        expectedLastUpdateAt?: number
    ): Promise<void> {
        try {
            const saved = await remoteStore.saveGame(game.gameId, game, expectedLastUpdateAt);
            if (saved && typeof saved.lastUpdateAt === 'number') {
                game.lastUpdateAt = saved.lastUpdateAt;
            }
        } catch (error) {
            if (error instanceof Error && error.name === 'RemoteVersionConflict') {
                throw new VersionConflictError(
                    expectedLastUpdateAt ?? 0,
                    (error as { actualLastUpdateAt?: number }).actualLastUpdateAt ?? game.lastUpdateAt,
                    'Game was modified by another request. Please retry.'
                );
            }
            logger.warn(
                `[TickRoomPagesStorage] remote save failed for ${game.gameId}; continuing with KV/room:`,
                error
            );
        }
    }

    function checkPendingVersion(expected: number | undefined, remote: TRecord | null, backup: TRecord | null) {
        if (expected === undefined) return;
        // A local early start lives only in KV. Do not let a stale remote lobby reopen it.
        const current = backup && isLocal(backup) ? backup : remote ?? backup;
        assertPendingVersionUnchanged(expected, current);
        if (current && current.status !== 'PENDING') {
            throw new VersionConflictError(expected, current.lastUpdateAt, 'The game is no longer pending.');
        }
    }

    async function saveGame(game: TRecord, expectedLastUpdateAt?: number): Promise<void> {
        const key = gameKey(game.gameId);
        const existingKv = await loadFromKv(game.gameId);

        if (game.status === 'PENDING') {
            await withPendingGameSaveLock(game.gameId, async () => {
                const freshRemote = await loadRemoteSafe(game.gameId);
                const freshKv = await loadFromKv(game.gameId);
                checkPendingVersion(expectedLastUpdateAt, freshRemote, freshKv);
                bumpPendingLastUpdateAt(game);
                await persistPendingLobbyRecord({
                    game,
                    expectedLastUpdateAt,
                    putKv: g => kv.put(key, g),
                    remote: remoteStore,
                    bestEffortRemote: true,
                    onRemoteSaveFailed: error => {
                        logger.warn(
                            `[TickRoomPagesStorage] PENDING remote save failed for ${game.gameId}:`,
                            error
                        );
                    }
                });
                await onAfterSave?.(game, freshKv?.status ?? freshRemote?.status);
            });
            return;
        }

        const previousStatus = existingKv?.status;
        const isLobbyActivation = existingKv?.status === 'PENDING' && game.status === 'ACTIVE';

        if (game.status === 'COMPLETED') {
            await kv.put(key, game);
            if (!isLocal(game)) {
                try {
                    await roomClient.stop(game.gameId);
                } catch (error) {
                    logger.warn(`[TickRoomPagesStorage] Room stop failed for completed game ${game.gameId}:`, error);
                }
                try {
                    await remoteStore.deleteGame(game.gameId);
                } catch (error) {
                    logger.warn(
                        `[TickRoomPagesStorage] Error deleting from DO for completed game ${game.gameId}:`,
                        error
                    );
                }
            }
            await onAfterSave?.(game, previousStatus);
            return;
        }

        const saveActiveGame = async () => {
            if (isLocal(game)) {
                await kv.put(key, game);
                await onAfterSave?.(game, previousStatus);
                return;
            }

            await saveRemoteBestEffort(game, expectedLastUpdateAt);
            await kv.put(key, game);
            const roomStarted = await roomClient.tryStart(game);
            if (!roomStarted) {
                logger.warn(
                    `[TickRoomPagesStorage] Room worker unavailable for ${game.gameId}; game saved to KV/DO. ${offlineHint}`
                );
            }
            await onAfterSave?.(game, previousStatus);
        };

        if (isLobbyActivation) {
            await withPendingGameSaveLock(game.gameId, async () => {
                const freshRemote = await loadRemoteSafe(game.gameId);
                const freshKv = await loadFromKv(game.gameId);
                checkPendingVersion(expectedLastUpdateAt, freshRemote, freshKv);
                await saveActiveGame();
            });
            return;
        }

        await saveActiveGame();
    }

    async function loadGame(
        gameId: string,
        options?: { preferKv?: boolean; preferRoom?: boolean }
    ): Promise<TRecord | null> {
        if (options?.preferKv) {
            return loadFromKv(gameId);
        }

        const kvRecord = await loadFromKv(gameId);
        if (kvRecord && isLocal(kvRecord)) {
            return kvRecord;
        }

        const preferRoom = options?.preferRoom === true;
        const remoteRecord = await loadRemoteSafe(gameId);

        // A finished record is enough. Probing an idle room keeps GET /state alive
        // after the match (rematch poll, refresh) whenever Shared is still ACTIVE.
        const shouldProbeRoom =
            !isTerminalMatchRecord(kvRecord) &&
            !isTerminalMatchRecord(remoteRecord) &&
            (preferRoom ||
                kvRecord?.status === 'PENDING' ||
                remoteRecord?.status === 'PENDING' ||
                kvRecord?.status === 'ACTIVE' ||
                remoteRecord?.status === 'ACTIVE' ||
                (!kvRecord && !remoteRecord));

        const roomRecord = shouldProbeRoom ? await loadRoomSafe(gameId) : null;

        return mergeTickRoomLoadRecords(kvRecord, remoteRecord, roomRecord, preferRoom);
    }

    async function loadPendingGame(gameId: string): Promise<TRecord | null> {
        const [remoteRecord, kvRecord] = await Promise.all([loadRemoteSafe(gameId), loadFromKv(gameId)]);
        if (kvRecord && isLocal(kvRecord) && kvRecord.status !== 'PENDING') return null;
        if (remoteRecord?.status === 'PENDING') {
            return remoteRecord;
        }
        if (remoteRecord?.status === 'ACTIVE' || remoteRecord?.status === 'COMPLETED') {
            return null;
        }

        if (kvRecord?.status === 'PENDING') {
            return kvRecord;
        }
        return null;
    }

    async function ensureRoomStarted(gameId: string): Promise<boolean> {
        const record = await loadGame(gameId, { preferRoom: true });
        if (!record || record.status !== 'ACTIVE' || !record.gameState) {
            return false;
        }

        if (isLocal(record)) {
            return true;
        }

        const existing = await loadRoomSafe(gameId);
        if (existing?.gameState) return true;

        return roomClient.tryStart(record);
    }

    async function isRoomSimulating(gameId: string): Promise<boolean> {
        const roomRecord = await loadRoomSafe(gameId);
        return !!roomRecord?.gameState && roomRecord.status === 'ACTIVE';
    }

    async function saveActiveGameToKv(game: TRecord, expectedLastUpdateAt?: number): Promise<void> {
        const key = gameKey(game.gameId);
        const existingGame = await loadFromKv(game.gameId);

        if (expectedLastUpdateAt !== undefined && existingGame && existingGame.lastUpdateAt !== expectedLastUpdateAt) {
            throw new VersionConflictError(
                expectedLastUpdateAt,
                existingGame.lastUpdateAt,
                'Game was modified by another request. Please retry.'
            );
        }

        await kv.put(key, game);

        if (game.status === 'COMPLETED' && existingGame?.status === 'ACTIVE') {
            await onAfterSave?.(game, existingGame.status);
        }
    }

    return {
        saveGame,
        loadGame,
        loadPendingGame,
        loadGameFromKvForTicks: loadFromKv,
        loadFromKv,
        ensureRoomStarted,
        isRoomSimulating,
        saveActiveGameToKv
    };
}
