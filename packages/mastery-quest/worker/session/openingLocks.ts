/**
 * Serialize async work by key. Concurrent callers with the same key await the
 * first run instead of starting a duplicate (join notify + subscribe backfill).
 *
 * Important: the lock promise is registered *before* `fn` runs. Calling `fn()`
 * before `locks.set` is unsafe — if `fn` awaits immediately, a second caller can
 * observe an empty map and start a duplicate opening.
 */
export async function withOpeningLock(
    locks: Map<string, Promise<void>>,
    key: string,
    fn: () => Promise<void>
): Promise<void> {
    const existing = locks.get(key);
    if (existing) {
        await existing;
        return;
    }

    let release!: () => void;
    const done = new Promise<void>(resolve => {
        release = resolve;
    });
    locks.set(key, done);

    try {
        await fn();
    } finally {
        locks.delete(key);
        release();
    }
}

export function classIntroLockKey(gameId: string): string {
    return `intro:${gameId}`;
}

export function studentOpeningLockKey(gameId: string, slotIndex: number): string {
    return `student:${gameId}:${slotIndex}`;
}
