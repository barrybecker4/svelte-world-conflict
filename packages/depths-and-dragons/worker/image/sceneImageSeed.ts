function hashSeedKey(key: string): number {
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
        hash = (hash * 31 + key.charCodeAt(i)) | 0;
    }
    return Math.abs(hash) % 2147483647 || 1;
}

/** Deterministic Flux seed from game id, present party slots, and room when known (0–2^31-1). */
export function sceneImageSeed(
    gameId: string,
    presentSlots: number[],
    roomId?: string
): number {
    const slots = [...presentSlots].sort((a, b) => a - b).join(',');
    const room = roomId?.trim();
    const key = room ? `${gameId}:${slots}:${room}` : `${gameId}:${slots}`;
    return hashSeedKey(key);
}

/** Deterministic Flux seed for a per-entity reference sheet (0–2^31-1). */
export function entityReferenceSeed(gameId: string, entityId: string): number {
    return hashSeedKey(`${gameId}:ref:${entityId}`);
}
