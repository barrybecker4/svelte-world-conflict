/**
 * PENDING lobby persistence: Shared game-state store first, KV backup (ADR 0015).
 */

import { logger } from '../platform/logger';

export type PendingLobbyRemoteStore<TRecord extends { lastUpdateAt?: number }> = {
    saveGame(gameId: string, game: TRecord, expectedLastUpdateAt?: number): Promise<TRecord | void>;
};

export type PersistPendingLobbyRecordOptions<TRecord extends { gameId: string; lastUpdateAt?: number }> = {
    game: TRecord;
    expectedLastUpdateAt?: number;
    putKv: (game: TRecord) => Promise<void>;
    remote: PendingLobbyRemoteStore<TRecord>;
    /**
     * When true, log and continue if remote save fails so KV still updates (local DX).
     * Version conflicts always throw.
     */
    bestEffortRemote?: boolean;
    onRemoteSaveFailed?: (error: unknown) => void;
};

function isRemoteVersionConflict(error: unknown): boolean {
    return error instanceof Error && error.name === 'RemoteVersionConflict';
}

/**
 * Write a PENDING lobby record to the Shared game-state store, then mirror to KV.
 */
export async function persistPendingLobbyRecord<
    TRecord extends { gameId: string; lastUpdateAt?: number }
>(options: PersistPendingLobbyRecordOptions<TRecord>): Promise<void> {
    const { game, expectedLastUpdateAt, putKv, remote, bestEffortRemote, onRemoteSaveFailed } = options;

    try {
        const saved = await remote.saveGame(game.gameId, game, expectedLastUpdateAt);
        if (saved && typeof saved.lastUpdateAt === 'number') {
            game.lastUpdateAt = saved.lastUpdateAt;
        }
    } catch (error) {
        if (isRemoteVersionConflict(error)) {
            throw error;
        }
        onRemoteSaveFailed?.(error);
        if (!bestEffortRemote) {
            throw error;
        }
        logger.warn(
            `[persistPendingLobbyRecord] remote PENDING save failed for ${game.gameId}; writing KV backup:`,
            error
        );
    }

    await putKv(game);
}
