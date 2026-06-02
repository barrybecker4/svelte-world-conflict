export interface LoreChunk {
    id: string;
    lorePackId: string;
    section: string;
    text: string;
}

import sunlessCitadel from '../../data/lore/sunless-citadel/chunks.json';
import cryptEmberKing from '../../data/lore/crypt-of-the-ember-king/chunks.json';
import forgeOfFury from '../../data/lore/forge-of-fury/chunks.json';

const packs: Record<string, LoreChunk[]> = {
    'sunless-citadel': sunlessCitadel as LoreChunk[],
    'crypt-of-the-ember-king': cryptEmberKing as LoreChunk[],
    'forge-of-fury': forgeOfFury as LoreChunk[]
};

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
