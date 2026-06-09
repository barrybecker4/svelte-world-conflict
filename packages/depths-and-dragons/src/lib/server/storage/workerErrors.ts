export class WorkerUnreachableError extends Error {
    constructor(
        readonly gameId: string,
        cause?: unknown
    ) {
        super(`Worker unreachable for ${gameId}`);
        this.name = 'WorkerUnreachableError';
        if (cause !== undefined) {
            (this as Error & { cause?: unknown }).cause = cause;
        }
    }
}

export class WorkerLoadFailedError extends Error {
    constructor(
        readonly gameId: string,
        readonly status: number
    ) {
        super(`Worker load failed for ${gameId}: ${status}`);
        this.name = 'WorkerLoadFailedError';
    }
}
