import type { LoreChunk } from './types';
import { LORE_PACKS } from '../scenario/scenarioRegistry.generated';

export type { LoreChunk } from './types';

const packs: Record<string, LoreChunk[]> = LORE_PACKS;

export function getLoreChunksForPack(lorePackId: string): LoreChunk[] {
    return packs[lorePackId] ?? [];
}

export function getAllLoreChunkMaps(): Map<string, LoreChunk> {
    const map = new Map<string, LoreChunk>();
    for (const chunks of Object.values(packs)) {
        for (const c of chunks) {
            map.set(c.id, c);
        }
    }
    return map;
}
