import { activeMonsterIdsForAnchorSlot } from '../../sheet/combat/combatDefeatSync';
import { getActiveLevelState } from '../../level/levelState';
import type { GameRecord } from '../../types';

export interface CombatHostileRef {
    refId: string;
    entityId: string;
    label: string;
}

/**
 * Hostile creatures in the anchor PC's room: blueprint monsters plus map presences
 * (e.g. a dragon placed via mapUpdate.present without a blueprint entity).
 */
export function combatHostilesForAnchorSlot(
    game: GameRecord,
    anchorSlot: number
): CombatHostileRef[] {
    const roomId = game.dnd.explorationMap?.positions[String(anchorSlot)]?.trim();
    if (!roomId) return [];

    const out: CombatHostileRef[] = [];
    const seen = new Set<string>();

    const levelState = getActiveLevelState(game);
    for (const instanceId of activeMonsterIdsForAnchorSlot(game, anchorSlot)) {
        const entity = levelState?.blueprint.entities.find((e) => e.id === instanceId);
        const refId = instanceId;
        if (seen.has(refId)) continue;
        seen.add(refId);
        out.push({
            refId,
            entityId: entity?.entityId ?? entity?.label ?? instanceId,
            label: entity?.label ?? instanceId
        });
    }

    for (const presence of game.dnd.explorationMap?.presences?.[roomId] ?? []) {
        const refId = presence.entityId.trim();
        if (!refId || seen.has(refId)) continue;
        seen.add(refId);
        out.push({
            refId,
            entityId: refId,
            label: presence.label.trim() || refId
        });
    }

    return out;
}
