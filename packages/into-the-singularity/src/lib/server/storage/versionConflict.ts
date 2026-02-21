/**
 * Version conflict error types for optimistic locking.
 * RemoteVersionConflictError is thrown by WebSocketWorkerGameRecordStore on 409.
 * VersionConflictError (in GameStorage) is thrown after mapping remote to local.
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
