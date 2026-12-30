import type { GameRecord, Tile } from '#lib/game/types.js';

/** WS wire state redacts other seats (and often the viewer's) as '?'. */
export function rackLooksRedacted(rack: Tile[] | undefined): boolean {
    return !!rack && rack.some(t => t.letter === '?');
}

/**
 * Merge a redacted WebSocket gameUpdate into local state.
 * - Ignores older snapshots (by lastUpdateAt).
 * - Preserves the viewer's unredacted rack when the wire payload hides it.
 * - Never regresses COMPLETED → ACTIVE (KV lag after DO delete).
 */
export function mergeRemoteGameUpdate(
    current: GameRecord | null,
    incoming: GameRecord,
    viewerSlot: number | null
): GameRecord {
    if (current && incoming.lastUpdateAt < current.lastUpdateAt) {
        return current;
    }
    if (current?.status === 'COMPLETED' && incoming.status !== 'COMPLETED') {
        return current;
    }

    let next: GameRecord = incoming;

    if (viewerSlot != null) {
        const key = String(viewerSlot);
        const wireRack = incoming.babble.racks[key];
        const localRack = current?.babble.racks[key];
        if (rackLooksRedacted(wireRack) && localRack && !rackLooksRedacted(localRack)) {
            next = {
                ...incoming,
                babble: {
                    ...incoming.babble,
                    racks: {
                        ...incoming.babble.racks,
                        [key]: localRack
                    }
                }
            };
        }
    }

    return next;
}

export type StallSyncDecision = {
    /** Show reconnecting instead of Live. */
    markStale: boolean;
    /** Fire a silent HTTP resync. */
    shouldResync: boolean;
};

/** When the socket still looks Live but snapshots stop arriving. */
export function decideStallSync(opts: {
    wsConnected: boolean;
    gameStatus: GameRecord['status'] | undefined;
    /** ms since we last applied a remote/local sync of game state. */
    msSinceLastSync: number;
    stallAfterMs?: number;
}): StallSyncDecision {
    const stallAfterMs = opts.stallAfterMs ?? 20_000;
    if (!opts.wsConnected || opts.gameStatus !== 'ACTIVE') {
        return { markStale: false, shouldResync: false };
    }
    if (opts.msSinceLastSync < stallAfterMs) {
        return { markStale: false, shouldResync: false };
    }
    return { markStale: true, shouldResync: true };
}
