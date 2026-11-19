import type { GameRecord } from '#lib/game/types.js';

/** True when KV has a newer save than the DO in-memory copy (Pages API or another writer). */
export function isStorageRecordNewerThan(inMemory: GameRecord, fresh: GameRecord | null | undefined): boolean {
    if (!fresh?.gameState) return false;
    const mine = inMemory.lastUpdateAt ?? 0;
    const theirs = fresh.lastUpdateAt ?? 0;
    return theirs > mine;
}
