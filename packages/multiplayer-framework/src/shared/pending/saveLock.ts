const saveChains = new Map<string, Promise<unknown>>();

/** Serialize PENDING lobby saves per game so concurrent joins cannot clobber each other. */
export function withPendingGameSaveLock<T>(gameId: string, fn: () => Promise<T>): Promise<T> {
    const run = (saveChains.get(gameId) ?? Promise.resolve()).then(fn);
    const tracked = run.catch(() => undefined);
    saveChains.set(gameId, tracked);
    tracked.finally(() => {
        if (saveChains.get(gameId) === tracked) {
            saveChains.delete(gameId);
        }
    });
    return run;
}
