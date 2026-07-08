export interface VersionedPendingGame {
    lastUpdateAt: number;
}

/** Thrown when a save fails because `lastUpdateAt` changed since load. */
export class VersionConflictError extends Error {
    constructor(
        readonly expectedLastUpdateAt: number,
        readonly actualLastUpdateAt: number,
        message = 'Game was modified by another request'
    ) {
        super(message);
        this.name = 'VersionConflictError';
    }
}

export class PendingVersionConflictError extends VersionConflictError {
    constructor(expectedLastUpdateAt: number, actualLastUpdateAt: number) {
        super(expectedLastUpdateAt, actualLastUpdateAt, 'Pending game was modified by another request');
        this.name = 'PendingVersionConflictError';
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
    return error instanceof VersionConflictError;
}

export function bumpPendingLastUpdateAt<T extends VersionedPendingGame>(game: T): T {
    game.lastUpdateAt = Date.now();
    return game;
}
