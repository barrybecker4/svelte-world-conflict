import type { BookkeepingDiff } from '../../bookkeeping/schema';
import type { ResolvedRoll } from '../../dice/resolveRolls';
import { getActiveLevelState, isBlueprintMode } from '../../level/levelState';
import { slotsWitnessingThread } from '../../map/explorationMap';
import type { GameRecord } from '../../types';
import type { PlayerBeatPlan } from '../../turn/plan/playerBeatPlan';
import { adjustCountedMonsterDefeatsInDiff } from './combatPresenceSync';

export type DefeatedEntityState = { entityId: string; state: 'defeated' };

/** Keep only blueprint monster ids that exist on the active level. */
export function normalizeBeatPlanDefeatedEntities(
    game: GameRecord,
    entityIds: string[] | undefined
): string[] {
    if (!entityIds?.length || !isBlueprintMode(game)) return [];

    const levelState = getActiveLevelState(game);
    if (!levelState) return [];

    const monsters = new Set(
        levelState.blueprint.entities.filter((e) => e.kind === 'monster').map((e) => e.id)
    );
    const out: string[] = [];
    for (const raw of entityIds) {
        const id = raw.trim();
        if (!id || !monsters.has(id)) continue;
        if (!out.includes(id)) out.push(id);
    }
    return out;
}

function roomsForWitnessingSlots(game: GameRecord, witnessingSlots: number[]): Set<string> {
    const rooms = new Set<string>();
    for (const slot of witnessingSlots) {
        const roomId = game.dnd.explorationMap?.positions[String(slot)]?.trim();
        if (roomId) rooms.add(roomId);
    }
    return rooms;
}

function activeMonsterIdsInRooms(game: GameRecord, rooms: Set<string>): string[] {
    const levelState = getActiveLevelState(game);
    if (!levelState || rooms.size === 0) return [];

    const out: string[] = [];
    for (const entity of levelState.blueprint.entities) {
        if (entity.kind !== 'monster' || !rooms.has(entity.roomId)) continue;
        const state = levelState.revealState.entityStates[entity.id] ?? 'hidden';
        if (state === 'defeated' || state === 'hidden') continue;
        out.push(entity.id);
    }
    return out;
}

/** Active blueprint monster ids in the anchor PC's current room. */
export function activeMonsterIdsForAnchorSlot(game: GameRecord, anchorSlot: number): string[] {
    const roomId = game.dnd.explorationMap?.positions[String(anchorSlot)]?.trim();
    if (!roomId) return [];
    return activeMonsterIdsInRooms(game, new Set([roomId]));
}

function pcAttackHitWithDamage(
    beatPlan: PlayerBeatPlan,
    resolvedRolls: ResolvedRoll[]
): { hit: boolean; damageCount: number } {
    const plannedById = new Map(beatPlan.rolls.map((r) => [r.id, r]));
    const pcAttackHit = resolvedRolls.some((r) => {
        if (r.kind !== 'attack' || !r.hit) return false;
        return plannedById.get(r.id)?.sheetId != null;
    });
    const damageCount = resolvedRolls.filter(
        (r) => r.kind === 'damage' && !r.skipped && r.total > 0
    ).length;
    return { hit: pcAttackHit, damageCount };
}

/**
 * When server rolls confirm PC hits and damage, infer defeated blueprint monsters in the
 * current room without waiting on bookkeeping JSON.
 */
export function inferDefeatedEntitiesFromCombatRolls(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    resolvedRolls: ResolvedRoll[],
    witnessingSlots: number[]
): string[] {
    if (!isBlueprintMode(game) || beatPlan.rolls.length === 0 || resolvedRolls.length === 0) {
        return [];
    }

    const { hit, damageCount } = pcAttackHitWithDamage(beatPlan, resolvedRolls);
    if (!hit) return [];

    const rooms = roomsForWitnessingSlots(game, witnessingSlots);
    const activeInRooms = activeMonsterIdsInRooms(game, rooms);
    if (activeInRooms.length === 0) return [];

    if (damageCount > 0) {
        if (activeInRooms.length === 1) return activeInRooms;
        if (activeInRooms.length <= damageCount) return activeInRooms;
        return [];
    }

    return activeInRooms.length === 1 ? activeInRooms : [];
}

export function mergeDefeatedEntityStates(
    existing: DefeatedEntityState[] | undefined,
    entityIds: string[]
): DefeatedEntityState[] {
    const byId = new Map<string, DefeatedEntityState>();
    for (const entry of existing ?? []) {
        const entityId = entry.entityId.trim();
        if (!entityId) continue;
        byId.set(entityId, { entityId, state: 'defeated' });
    }
    for (const entityId of entityIds) {
        byId.set(entityId, { entityId, state: 'defeated' });
    }
    return [...byId.values()];
}

/**
 * When bookkeeping marks some but not all active room monsters defeated after PC hits,
 * infer the remaining active monsters in that room were also slain this beat.
 */
export function inferPartialRoomDefeatsFromBookkeeping(
    game: GameRecord,
    diff: BookkeepingDiff,
    beatPlan: PlayerBeatPlan,
    resolvedRolls: ResolvedRoll[],
    witnessingSlots: number[]
): string[] {
    if (!isBlueprintMode(game) || beatPlan.rolls.length === 0 || resolvedRolls.length === 0) {
        return [];
    }

    const { hit, damageCount } = pcAttackHitWithDamage(beatPlan, resolvedRolls);
    if (!hit || damageCount === 0) return [];

    const rooms = roomsForWitnessingSlots(game, witnessingSlots);
    const activeInRooms = activeMonsterIdsInRooms(game, rooms);
    if (activeInRooms.length <= 1) return [];

    const bookkeepingDefeated = new Set(
        (diff.mapUpdate?.entityStates ?? [])
            .filter((entry) => entry.state === 'defeated')
            .map((entry) => entry.entityId.trim())
    );
    const hasPartial = activeInRooms.some((id) => bookkeepingDefeated.has(id));
    if (!hasPartial) return [];

    return activeInRooms;
}

export function mergeCombatDefeatsIntoBookkeepingDiff(
    diff: BookkeepingDiff,
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    resolvedRolls: ResolvedRoll[],
    threadId: string,
    options: { oocOnlyBeat?: boolean } = {}
): { diff: BookkeepingDiff; entityIds: string[] } {
    if (options.oocOnlyBeat || !isBlueprintMode(game)) {
        return { diff, entityIds: [] };
    }

    const witnessingSlots = slotsWitnessingThread(game, threadId);
    const fromBeatPlan = normalizeBeatPlanDefeatedEntities(game, beatPlan.defeatedEntities);
    const fromRolls = inferDefeatedEntitiesFromCombatRolls(
        game,
        beatPlan,
        resolvedRolls,
        witnessingSlots
    );
    const fromPartial = inferPartialRoomDefeatsFromBookkeeping(
        game,
        diff,
        beatPlan,
        resolvedRolls,
        witnessingSlots
    );
    const entityIds = [...new Set([...fromBeatPlan, ...fromRolls, ...fromPartial])];
    if (entityIds.length === 0) return { diff, entityIds: [] };

    const merged = mergeDefeatedEntityStates(
        diff.mapUpdate?.entityStates?.filter(
            (e): e is DefeatedEntityState => e.state === 'defeated'
        ),
        entityIds
    );
    const withDefeats: BookkeepingDiff = {
        ...diff,
        mapUpdate: {
            ...(diff.mapUpdate ?? {}),
            entityStates: merged
        }
    };
    return {
        diff: adjustCountedMonsterDefeatsInDiff(game, withDefeats, beatPlan, resolvedRolls),
        entityIds
    };
}
