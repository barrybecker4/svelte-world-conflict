export class VersionConflictError extends Error {
    constructor(
        readonly gameId: string,
        message: string
    ) {
        super(message);
        this.name = 'VersionConflictError';
    }
}
