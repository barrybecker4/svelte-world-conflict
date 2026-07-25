/**
 * Named-seat hybrid KV + Shared game-state store read policy for party games.
 */

import { logger } from '../platform/logger';

export type NamedSeatHybridGameRecord = {
    gameId: string;
    status: 'PENDING' | 'ACTIVE' | 'COMPLETED';
    lastUpdateAt: number;
};

export type NamedSeatHybridGameLoaderConfig<TGame extends NamedSeatHybridGameRecord> = {
    loadKv: (gameId: string) => Promise<TGame | null>;
    loadRemote: (gameId: string) => Promise<TGame | null>;
    /** Defaults to framework logger warn. */
    onRemoteLoadFailed?: (gameId: string, error: unknown) => void;
};

/**
 * Merge KV and DO records for authoritative `loadGame` reads.
 *
 * 1. KV COMPLETED wins (DO may retain stale ACTIVE after finish cleanup).
 * 2. DO ACTIVE/COMPLETED wins over non-terminal KV.
 * 3. KV ACTIVE when DO is absent or non-authoritative.
 * 4. KV PENDING over stale DO PENDING (DO ACTIVE handled in step 2).
 * 5. Fallback to whichever exists.
 */
export function mergeNamedSeatKvAndRemote<TGame extends NamedSeatHybridGameRecord>(
    kvGame: TGame | null,
    remoteGame: TGame | null
): TGame | null {
    if (kvGame?.status === 'COMPLETED') {
        return kvGame;
    }

    if (remoteGame?.status === 'ACTIVE' || remoteGame?.status === 'COMPLETED') {
        return remoteGame;
    }

    if (kvGame?.status === 'ACTIVE') {
        return kvGame;
    }

    if (kvGame?.status === 'PENDING') {
        return kvGame;
    }

    return remoteGame ?? kvGame;
}

/**
 * Lobby join read when KV is still PENDING: prefer KV unless DO has a newer ACTIVE record.
 */
export function resolveNamedSeatLobbyGame<TGame extends NamedSeatHybridGameRecord>(
    kvGame: TGame,
    remoteGame: TGame | null
): TGame {
    if (remoteGame?.status === 'ACTIVE' && remoteGame.lastUpdateAt >= kvGame.lastUpdateAt) {
        return remoteGame;
    }
    return kvGame;
}

export interface NamedSeatHybridGameLoader<TGame extends NamedSeatHybridGameRecord> {
    fetchGame(gameId: string): Promise<TGame | null>;
    loadLobbyGame(gameId: string, fallback: () => Promise<TGame | null>): Promise<TGame | null>;
}

export function createNamedSeatHybridGameLoader<TGame extends NamedSeatHybridGameRecord>(
    config: NamedSeatHybridGameLoaderConfig<TGame>
): NamedSeatHybridGameLoader<TGame> {
    const onRemoteLoadFailed =
        config.onRemoteLoadFailed ??
        ((gameId, error) => {
            logger.warn(`[NamedSeatHybridGameLoader] remote load failed for ${gameId}:`, error);
        });

    async function loadRemoteSafe(gameId: string): Promise<TGame | null> {
        try {
            return await config.loadRemote(gameId);
        } catch (error) {
            onRemoteLoadFailed(gameId, error);
            return null;
        }
    }

    return {
        async fetchGame(gameId: string): Promise<TGame | null> {
            const kvGame = await config.loadKv(gameId);
            const remoteGame = await loadRemoteSafe(gameId);
            return mergeNamedSeatKvAndRemote(kvGame, remoteGame);
        },

        async loadLobbyGame(gameId: string, fallback: () => Promise<TGame | null>): Promise<TGame | null> {
            const kvGame = await config.loadKv(gameId);
            if (!kvGame) {
                return fallback();
            }
            if (kvGame.status !== 'PENDING') {
                return fallback();
            }

            const remoteGame = await loadRemoteSafe(gameId);
            return resolveNamedSeatLobbyGame(kvGame, remoteGame);
        }
    };
}
