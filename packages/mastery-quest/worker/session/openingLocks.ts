/**
 * Serialize async work by key. Concurrent callers with the same key await the
 * first run instead of starting a duplicate (join notify + subscribe backfill).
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
    const run = fn().finally(() => {
        locks.delete(key);
    });
    locks.set(key, run);
    await run;
}

export function classIntroLockKey(gameId: string): string {
    return `intro:${gameId}`;
}

export function studentOpeningLockKey(gameId: string, slotIndex: number): string {
    return `student:${gameId}:${slotIndex}`;
}
