import { activeMonsterIdsForAnchorSlot } from '../../sheet/combat/combatDefeatSync';
import { getActiveLevelState } from '../../level/levelState';
import type { GameRecord } from '../../types';

export interface CombatHostileRef {
    refId: string;
    entityId: string;
    label: string;
}

export interface CombatHostilesOptions {
    /** Include blueprint monsters not yet revealed on the map (hidden state). */
    includeUnrevealed?: boolean;
}

function blueprintMonsterIdsInRoom(
    game: GameRecord,
    roomId: string,
    includeUnrevealed: boolean
): string[] {
    const levelState = getActiveLevelState(game);
    if (!levelState) return [];

    const out: string[] = [];
    for (const entity of levelState.blueprint.entities) {
        if (entity.kind !== 'monster' || entity.roomId !== roomId) continue;
        const state = levelState.revealState.entityStates[entity.id] ?? 'hidden';
        if (state === 'defeated') continue;
        if (!includeUnrevealed && state === 'hidden') continue;
        out.push(entity.id);
    }
    return out;
}

/**
 * Hostile creatures in the anchor PC's room: blueprint monsters plus map presences
 * (e.g. a dragon placed via mapUpdate.present without a blueprint entity).
 */
export function combatHostilesForAnchorSlot(
    game: GameRecord,
    anchorSlot: number,
    options?: CombatHostilesOptions
): CombatHostileRef[] {
    const roomId = game.dnd.explorationMap?.positions[String(anchorSlot)]?.trim();
    if (!roomId) return [];

    const includeUnrevealed = options?.includeUnrevealed === true;
    const out: CombatHostileRef[] = [];
    const seen = new Set<string>();

    const levelState = getActiveLevelState(game);
    const monsterIds = includeUnrevealed
        ? blueprintMonsterIdsInRoom(game, roomId, true)
        : activeMonsterIdsForAnchorSlot(game, anchorSlot);

    for (const instanceId of monsterIds) {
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

    for (const marker of game.dnd.explorationMap?.entityMarkers?.[roomId] ?? []) {
        if (marker.kind !== 'monster') continue;
        if (marker.state === 'defeated' || marker.state === 'hidden') continue;
        const refId = marker.entityId.trim();
        if (!refId || seen.has(refId)) continue;
        const blueprintState = levelState?.revealState.entityStates[refId];
        if (blueprintState === 'defeated') continue;
        if (!includeUnrevealed && blueprintState === 'hidden') continue;
        seen.add(refId);
        const entity = levelState?.blueprint.entities.find((e) => e.id === refId);
        out.push({
            refId,
            entityId: entity?.entityId ?? refId,
            label: marker.label.trim() || entity?.label || refId
        });
    }

    return out;
}
