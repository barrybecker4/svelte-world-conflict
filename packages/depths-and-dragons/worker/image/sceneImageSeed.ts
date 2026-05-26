function hashSeedKey(key: string): number {
    let hash = 0;
    for (let i = 0; i < key.length; i++) {
        hash = (hash * 31 + key.charCodeAt(i)) | 0;
    }
    return Math.abs(hash) % 2147483647 || 1;
}

/** Deterministic Flux seed from game id and present party slots (0–2^31-1). */
export function sceneImageSeed(gameId: string, presentSlots: number[]): number {
    const key = `${gameId}:${[...presentSlots].sort((a, b) => a - b).join(',')}`;
    return hashSeedKey(key);
}

/** Deterministic Flux seed for a per-entity reference sheet (0–2^31-1). */
export function entityReferenceSeed(gameId: string, entityId: string): number {
    return hashSeedKey(`${gameId}:ref:${entityId}`);
}
