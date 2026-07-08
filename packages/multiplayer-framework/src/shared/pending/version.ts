export interface VersionedPendingGame {
    lastUpdateAt: number;
}

export class PendingVersionConflictError extends Error {
    readonly name = 'PendingVersionConflictError';

    constructor(
        readonly expectedLastUpdateAt: number,
        readonly actualLastUpdateAt: number
    ) {
        super('Pending game was modified by another request');
    }
}

/** Fail the save when another join (or lobby update) changed the record since load. */
export function assertPendingVersionUnchanged(
    expectedLastUpdateAt: number,
    current: VersionedPendingGame | null | undefined
): void {
    const actual = current?.lastUpdateAt ?? 0;
    if (actual !== expectedLastUpdateAt) {
        throw new PendingVersionConflictError(expectedLastUpdateAt, actual);
    }
}

export function isPendingVersionConflict(error: unknown): boolean {
    if (error instanceof PendingVersionConflictError) {
        return true;
    }
    return error instanceof Error && error.name === 'VersionConflictError';
}

export function bumpPendingLastUpdateAt<T extends VersionedPendingGame>(game: T): T {
    game.lastUpdateAt = Date.now();
    return game;
}
