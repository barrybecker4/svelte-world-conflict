import type { GameRecord, Tile } from './types';

/**
 * Hide other players' racks. Viewer sees only their own rack letters.
 */
export function redactGameForSlot(game: GameRecord, forSlot: number | null): GameRecord {
    const clone: GameRecord = structuredClone(game);
    const racks: Record<string, Tile[]> = {};
    for (const [key, tiles] of Object.entries(clone.babble.racks)) {
        if (forSlot != null && key === String(forSlot)) {
            racks[key] = tiles;
        } else {
            racks[key] = tiles.map(t => ({ id: t.id, letter: '?' }));
        }
    }
    clone.babble.racks = racks;
    // Bag contents hidden; only count exposed via bag.length
    clone.babble.bag = clone.babble.bag.map(t => ({ id: t.id, letter: '?' }));
    return clone;
}

/** @deprecated alias — preferred name is redactGameForSlot */
export const redactGameForApi = redactGameForSlot;

export function isPlaying(game: GameRecord): boolean {
    return game.status === 'ACTIVE';
}
