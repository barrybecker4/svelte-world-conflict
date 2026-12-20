import type { GameRecord } from '@dnd/game-core/types';

type LobbySecrets = GameRecord & {
    eligibleHostIds?: Record<number, string>;
};

function occupiedSlots(game: GameRecord): Set<string> {
    return new Set(
        game.players.filter(player => player.name.trim() && !player.isAI).map(player => String(player.slotIndex))
    );
}

function mergeOccupiedMap<T>(
    incoming: Record<string, T> | undefined,
    existing: Record<string, T> | undefined,
    occupied: Set<string>
): Record<string, T> | undefined {
    const merged: Record<string, T> = { ...(existing ?? {}), ...(incoming ?? {}) };
    for (const key of Object.keys(merged)) {
        if (!occupied.has(key)) delete merged[key];
    }
    return Object.keys(merged).length > 0 ? merged : undefined;
}

/** Keep seat claims when a redacted lobby snapshot is persisted over the authoritative record. */
export function preserveLobbySecrets(incoming: GameRecord, existing: GameRecord | null): GameRecord {
    if (!existing) return incoming;
    const occupied = occupiedSlots(incoming);
    const next = incoming as LobbySecrets;
    const prev = existing as LobbySecrets;
    const slotClaims = mergeOccupiedMap(incoming.slotClaims, existing.slotClaims, occupied);
    const eligibleHostIds = mergeOccupiedMap(
        next.eligibleHostIds as Record<string, string> | undefined,
        prev.eligibleHostIds as Record<string, string> | undefined,
        occupied
    );
    return {
        ...incoming,
        ...(slotClaims ? { slotClaims } : { slotClaims: undefined }),
        ...(eligibleHostIds ? { eligibleHostIds } : {})
    };
}
