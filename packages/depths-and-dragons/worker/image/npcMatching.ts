import type { GameRecord, VisualEntity } from '@dnd/game-core/types';
import {
    matchedNpcEntitiesForRoom,
    roomHasStructuredCreatures
} from '@dnd/game-core/sceneImage/roomCreatures';
import { entityMatchesPrompt } from '@dnd/game-core/visual/visualRegistry';

export function matchedNpcEntities(
    game: GameRecord,
    dmPrompt: string,
    presentPcIds: Set<string>,
    anchorSlot?: number
): VisualEntity[] {
    if (anchorSlot != null && roomHasStructuredCreatures(game, anchorSlot)) {
        return matchedNpcEntitiesForRoom(game, anchorSlot, presentPcIds);
    }
    const registry = game.dnd.visualRegistry;
    if (!registry) return [];
    return Object.values(registry)
        .filter((e) => !presentPcIds.has(e.id) && entityMatchesPrompt(e, dmPrompt))
        .sort((a, b) => (a.lastSeenAt ?? 0) - (b.lastSeenAt ?? 0));
}
