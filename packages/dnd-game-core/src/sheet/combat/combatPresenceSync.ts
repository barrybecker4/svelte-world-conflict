import type { BookkeepingDiff, MapUpdate } from '../../bookkeeping/schema';
import type { BlueprintEntity, GameRecord } from '../../types';

type BookkeepingMapPresence = NonNullable<MapUpdate['present']>[number];
import type { ResolvedRoll } from '../../dice/resolveRolls';
import { getActiveLevelState, isBlueprintMode } from '../../level/levelState';
import type { PlayerBeatPlan } from '../../turn/plan/playerBeatPlan';
import { normalizeBeatPlanDefeatedEntities } from './combatDefeatSync';

function findBlueprintMonster(game: GameRecord, instanceId: string): BlueprintEntity | undefined {
    const levelState = getActiveLevelState(game);
    if (!levelState) return undefined;
    const key = instanceId.trim();
    return levelState.blueprint.entities.find(e => e.kind === 'monster' && e.id === key);
}

function presenceEntityId(entity: BlueprintEntity): string {
    return (entity.entityId ?? entity.id).trim();
}

function presenceCountInRoom(game: GameRecord, roomId: string, presenceKey: string, fallback: number): number {
    const row = game.dnd.explorationMap?.presences?.[roomId]?.find(p => p.entityId === presenceKey);
    if (row?.count != null && row.count > 0) return row.count;
    return fallback;
}

/** So blueprint map reprojection keeps the reduced living count after hydrateCampaignLevels. */
function setBlueprintMonsterLivingCount(game: GameRecord, instanceId: string, livingCount: number): void {
    const levelState = getActiveLevelState(game);
    if (!levelState) return;
    const entity = levelState.blueprint.entities.find(e => e.id === instanceId.trim());
    if (!entity || entity.kind !== 'monster') return;
    entity.count = Math.max(1, livingCount);
}

function pcDamageRollCount(beatPlan: PlayerBeatPlan, resolvedRolls: ResolvedRoll[]): number {
    if (beatPlan.rolls.length === 0 || resolvedRolls.length === 0) return 0;
    return resolvedRolls.filter(r => r.kind === 'damage' && !r.skipped && r.total > 0).length;
}

/**
 * When a blueprint monster has count > 1, a single kill this beat should reduce map presence
 * count instead of marking the whole group defeated.
 *
 * Beat-plan `defeatedEntities` with no PC damage rolls still means a full wipe (declared defeat).
 * If damage rolls land but do not cover the living count, reduce presence even when the beat plan
 * listed the group id (LLMs often list the instance id after killing one of a pair).
 */
export function adjustCountedMonsterDefeatsInDiff(
    game: GameRecord,
    diff: BookkeepingDiff,
    beatPlan: PlayerBeatPlan,
    resolvedRolls: ResolvedRoll[]
): BookkeepingDiff {
    if (!isBlueprintMode(game)) return diff;

    const entityStates = diff.mapUpdate?.entityStates;
    if (!entityStates?.length) return diff;

    const explicitDefeats = new Set(normalizeBeatPlanDefeatedEntities(game, beatPlan.defeatedEntities));
    const damageCount = pcDamageRollCount(beatPlan, resolvedRolls);

    const keptStates: typeof entityStates = [];
    const presentAdds: BookkeepingMapPresence[] = [...(diff.mapUpdate?.present ?? [])];

    for (const entry of entityStates) {
        if (entry.state !== 'defeated') {
            keptStates.push(entry);
            continue;
        }

        const instanceId = entry.entityId.trim();
        const entity = findBlueprintMonster(game, instanceId);
        const groupCount = Math.max(1, entity?.count ?? 1);

        if (!entity || groupCount <= 1) {
            keptStates.push(entry);
            continue;
        }

        const roomId = entity.roomId.trim();
        const key = presenceEntityId(entity);
        const current = presenceCountInRoom(game, roomId, key, groupCount);
        const declaredFullWipe = explicitDefeats.has(instanceId) && damageCount === 0;
        const killsThisBeat = declaredFullWipe ? current : Math.max(1, damageCount || 1);
        const remaining = current - killsThisBeat;

        if (remaining <= 0) {
            keptStates.push(entry);
            continue;
        }

        presentAdds.push({
            entityId: key,
            label: entity.label,
            locationId: roomId,
            count: remaining
        });
        setBlueprintMonsterLivingCount(game, instanceId, remaining);
    }

    const mapUpdate = { ...(diff.mapUpdate ?? {}) };
    if (keptStates.length > 0) mapUpdate.entityStates = keptStates;
    else delete mapUpdate.entityStates;

    if (presentAdds.length > 0) mapUpdate.present = presentAdds;
    else if (!diff.mapUpdate?.present?.length) delete mapUpdate.present;

    return { ...diff, mapUpdate: Object.keys(mapUpdate).length > 0 ? mapUpdate : undefined };
}
