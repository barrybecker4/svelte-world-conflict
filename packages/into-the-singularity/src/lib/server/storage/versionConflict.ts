/**
 * Version conflict error types for optimistic locking.
 * RemoteVersionConflictError is thrown by WebSocketWorkerGameRecordStore on 409.
 * VersionConflictError is thrown after mapping remote to local (re-exported from GameStorage).
 */

export class RemoteVersionConflictError extends Error {
    readonly name = 'RemoteVersionConflict' as const;
    constructor(
        message: string,
        public expectedLastUpdateAt?: number,
        public actualLastUpdateAt?: number
    ) {
        super(message);
    }
}

export function isRemoteVersionConflictError(error: unknown): error is RemoteVersionConflictError {
    return error instanceof RemoteVersionConflictError && error.name === 'RemoteVersionConflict';
}

export class VersionConflictError extends Error {
    constructor(
        public gameId: string,
        public expectedLastUpdateAt: number,
        public actualLastUpdateAt: number,
        message: string
    ) {
        super(message);
        this.name = 'VersionConflictError';
    }
}

export function throwIfVersionConflict(error: unknown, gameId: string, expectedLastUpdateAt?: number): void {
    if (!isRemoteVersionConflictError(error)) return;
    throw new VersionConflictError(
        gameId,
        error.expectedLastUpdateAt ?? expectedLastUpdateAt ?? 0,
        error.actualLastUpdateAt ?? 0,
        'Game was modified by another request. Please retry.'
    );
}
