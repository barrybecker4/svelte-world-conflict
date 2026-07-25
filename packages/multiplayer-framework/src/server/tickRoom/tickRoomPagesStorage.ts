/**
 * Tick Room Pages Storage — hybrid PENDING/ACTIVE/COMPLETED persistence for arena Games.
 */

import {
    assertPendingVersionUnchanged,
    bumpPendingLastUpdateAt,
    logger,
    VersionConflictError,
    withPendingGameSaveLock
} from '../../shared';
import type { StorageAdapter } from '../storage/StorageAdapter';
import type { TickRoomPagesClient, TickRoomPagesGameRecord } from './tickRoomPagesClient';

export type TickRoomPagesOnAfterSave<TRecord extends TickRoomPagesGameRecord> = (
    game: TRecord,
    previousStatus?: TRecord['status']
) => void | Promise<void>;

export type TickRoomPagesRemoteStorePort = {
    deleteGame(gameId: string): Promise<void>;
};

export type TickRoomPagesStorageConfig<TRecord extends TickRoomPagesGameRecord> = {
    kv: StorageAdapter;
    keyPrefix: string;
    roomClient: TickRoomPagesClient<TRecord>;
    remoteStore: TickRoomPagesRemoteStorePort;
    /** Appended to the warn log when tryStart returns false. */
    offlineHint: string;
    onAfterSave?: TickRoomPagesOnAfterSave<TRecord>;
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

export function createTickRoomPagesStorage<TRecord extends TickRoomPagesGameRecord>(
    config: TickRoomPagesStorageConfig<TRecord>
): TickRoomPagesStorage<TRecord> {
    const { kv, keyPrefix, roomClient, remoteStore, offlineHint, onAfterSave } = config;

    function gameKey(gameId: string): string {
        return `${keyPrefix}${gameId}`;
    }

    async function loadFromKv(gameId: string): Promise<TRecord | null> {
        return kv.get<TRecord>(gameKey(gameId));
    }

    async function saveGame(game: TRecord, expectedLastUpdateAt?: number): Promise<void> {
        const key = gameKey(game.gameId);
        const existingKv = await loadFromKv(game.gameId);

        if (game.status === 'PENDING') {
            await withPendingGameSaveLock(game.gameId, async () => {
                const freshKv = await loadFromKv(game.gameId);
                if (expectedLastUpdateAt !== undefined) {
                    assertPendingVersionUnchanged(expectedLastUpdateAt, freshKv);
                }
                bumpPendingLastUpdateAt(game);
                await kv.put(key, game);
                await onAfterSave?.(game, freshKv?.status);
            });
            return;
        }

        const previousStatus = existingKv?.status;
        const isLobbyActivation = existingKv?.status === 'PENDING' && game.status === 'ACTIVE';

        if (game.status === 'COMPLETED') {
            await kv.put(key, game);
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
            await onAfterSave?.(game, previousStatus);
            return;
        }

        const saveActiveGame = async () => {
            await kv.put(key, game);
            const roomStarted = await roomClient.tryStart(game);
            if (!roomStarted) {
                logger.warn(
                    `[TickRoomPagesStorage] Room worker unavailable for ${game.gameId}; game saved to KV. ${offlineHint}`
                );
            }
            await onAfterSave?.(game, previousStatus);
        };

        if (isLobbyActivation) {
            await withPendingGameSaveLock(game.gameId, async () => {
                const freshKv = await loadFromKv(game.gameId);
                if (expectedLastUpdateAt !== undefined) {
                    assertPendingVersionUnchanged(expectedLastUpdateAt, freshKv);
                }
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
        if (!kvRecord) {
            return null;
        }

        if (kvRecord.status === 'PENDING' || kvRecord.status === 'COMPLETED') {
            return kvRecord;
        }

        if (!options?.preferRoom) {
            return kvRecord;
        }

        const roomRecord = await roomClient.loadGame(gameId);
        return roomRecord ?? kvRecord;
    }

    async function ensureRoomStarted(gameId: string): Promise<boolean> {
        const kvRecord = await loadFromKv(gameId);
        if (!kvRecord || kvRecord.status !== 'ACTIVE' || !kvRecord.gameState) {
            return false;
        }

        const existing = await roomClient.loadGame(gameId);
        if (existing?.gameState) return true;

        return roomClient.tryStart(kvRecord);
    }

    async function isRoomSimulating(gameId: string): Promise<boolean> {
        const kvRecord = await loadFromKv(gameId);
        if (!kvRecord || kvRecord.status !== 'ACTIVE') {
            return false;
        }

        const roomRecord = await roomClient.loadGame(gameId);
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
        loadPendingGame: loadFromKv,
        loadGameFromKvForTicks: loadFromKv,
        loadFromKv,
        ensureRoomStarted,
        isRoomSimulating,
        saveActiveGameToKv
    };
}
