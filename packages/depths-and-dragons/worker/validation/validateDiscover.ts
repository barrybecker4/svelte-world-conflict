import type { BookkeepingDiff } from '@dnd/game-core/bookkeeping/schema';
import { isBlueprintMode } from '@dnd/game-core/level/levelState';
import type { ExplorationMap } from '@dnd/game-core/types';
import type { BookkeepingValidationContext, BookkeepingValidationWarning } from './types';

function hasStairsLandmark(map: ExplorationMap, locationId: string): boolean {
    return map.landmarks?.[locationId]?.some((lm) => lm.kind === 'stairs') ?? false;
}

export function validateDiscover(
    diff: BookkeepingDiff,
    ctx: BookkeepingValidationContext
): BookkeepingValidationWarning[] {
    const warnings: BookkeepingValidationWarning[] = [];
    if (!ctx.game || isBlueprintMode(ctx.game)) return warnings;

    const map = ctx.game.dnd.explorationMap;
    for (const entry of diff.mapUpdate?.discover ?? []) {
        const connectFrom = entry.connectFrom?.trim();
        if (!connectFrom || !map?.locations[connectFrom]) continue;
        if (!hasStairsLandmark(map, connectFrom)) continue;
        if (!entry.levelDelta) {
            warnings.push({
                code: 'discover_missing_level_delta',
                message: `mapUpdate.discover "${entry.id}" connects from "${connectFrom}" (stairs landmark) but levelDelta is missing — use "down", "up", or "same"`
            });
        } else if (entry.levelDelta === 'same') {
            warnings.push({
                code: 'discover_level_delta_same_with_stairs',
                message: `mapUpdate.discover "${entry.id}" has levelDelta "same" but connectFrom "${connectFrom}" has a stairs landmark — use "down" or "up" for vertical travel`
            });
        }
    }

    return warnings;
}
