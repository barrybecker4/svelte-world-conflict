/**
 * Named-seat hybrid KV + Shared game-state store read policy for party games.
 * PENDING authority: Shared store (ADR 0015).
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

function hasPlayerRoster(game: NamedSeatHybridGameRecord | null | undefined): boolean {
    return Array.isArray((game as { players?: unknown } | null | undefined)?.players);
}

/** Prefer a PENDING record that still has seats when the newer/DO copy is incomplete. */
function preferPendingWithRoster<TGame extends NamedSeatHybridGameRecord>(
    preferred: TGame,
    fallback: TGame | null
): TGame {
    if (hasPlayerRoster(preferred) || !fallback || !hasPlayerRoster(fallback)) {
        return preferred;
    }
    return fallback;
}

/**
 * Prefer newer PENDING by lastUpdateAt; Shared store wins on tie.
 * If the winner lacks `players` but the other PENDING has them, keep the rostered copy
 * (avoids join crashes on incomplete DO reads).
 */
export function pickNewerPending<TGame extends NamedSeatHybridGameRecord>(
    kvGame: TGame | null,
    remoteGame: TGame | null
): TGame | null {
    const kvPending = kvGame?.status === 'PENDING' ? kvGame : null;
    const remotePending = remoteGame?.status === 'PENDING' ? remoteGame : null;
    if (!kvPending) return remotePending;
    if (!remotePending) return kvPending;
    if (remotePending.lastUpdateAt > kvPending.lastUpdateAt) {
        return preferPendingWithRoster(remotePending, kvPending);
    }
    if (kvPending.lastUpdateAt > remotePending.lastUpdateAt) {
        return preferPendingWithRoster(kvPending, remotePending);
    }
    return preferPendingWithRoster(remotePending, kvPending);
}

/**
 * Merge KV and DO records for authoritative `loadGame` reads.
 *
 * 1. KV COMPLETED wins over a non-terminal DO (which may retain stale ACTIVE after finish cleanup).
 *    A DO COMPLETED at least as new wins: KV may not have propagated a later write.
 * 2. DO ACTIVE/COMPLETED wins over non-terminal KV.
 * 3. KV ACTIVE when DO is absent or non-authoritative.
 * 4. PENDING: newer lastUpdateAt; DO preferred on tie (ADR 0015).
 * 5. Fallback to whichever exists.
 */
export function mergeNamedSeatKvAndRemote<TGame extends NamedSeatHybridGameRecord>(
    kvGame: TGame | null,
    remoteGame: TGame | null
): TGame | null {
    if (kvGame?.status === 'COMPLETED') {
        const remoteIsCurrent = remoteGame?.status === 'COMPLETED' && remoteGame.lastUpdateAt >= kvGame.lastUpdateAt;
        return remoteIsCurrent ? remoteGame : kvGame;
    }

    if (remoteGame?.status === 'ACTIVE' || remoteGame?.status === 'COMPLETED') {
        return remoteGame;
    }

    if (kvGame?.status === 'ACTIVE') {
        return kvGame;
    }

    const pending = pickNewerPending(kvGame, remoteGame);
    if (pending) {
        return pending;
    }

    return remoteGame ?? kvGame;
}

/**
 * Lobby join read: DO ACTIVE wins when newer/equal; else newer PENDING (DO on tie).
 */
export function resolveNamedSeatLobbyGame<TGame extends NamedSeatHybridGameRecord>(
    kvGame: TGame,
    remoteGame: TGame | null
): TGame {
    if (remoteGame?.status === 'ACTIVE' && remoteGame.lastUpdateAt >= kvGame.lastUpdateAt) {
        return remoteGame;
    }
    if (kvGame.status === 'PENDING') {
        return pickNewerPending(kvGame, remoteGame) ?? kvGame;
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
            const remoteGame = await loadRemoteSafe(gameId);

            if (!kvGame) {
                if (remoteGame?.status === 'PENDING' || remoteGame?.status === 'ACTIVE') {
                    return remoteGame;
                }
                return fallback();
            }
            if (kvGame.status !== 'PENDING') {
                return fallback();
            }

            return resolveNamedSeatLobbyGame(kvGame, remoteGame);
        }
    };
}
