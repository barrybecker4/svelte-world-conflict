const saveChains = new Map<string, Promise<unknown>>();

/** Serialize PENDING lobby saves per game so concurrent joins cannot clobber each other. */
export function withPendingGameSaveLock<T>(gameId: string, fn: () => Promise<T>): Promise<T> {
    const run = (saveChains.get(gameId) ?? Promise.resolve()).then(fn);
    saveChains.set(
        gameId,
        run.catch(() => undefined)
    );
    return run;
}
