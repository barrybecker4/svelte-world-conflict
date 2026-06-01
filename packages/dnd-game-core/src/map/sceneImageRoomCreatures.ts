import type { GameRecord, VisualEntity } from '../types';
import { getActiveLevelState } from '../level/levelState';
import { normalizeVisualEntityId } from '../visual/visualRegistry';
import { resolveAnchorRoomId } from './sceneImageEnvironmentContext';

export interface RoomCreatureForScene {
    entityId: string;
    label: string;
    count: number;
}

/** Structured occupants in the anchor PC's room (map presences, else active blueprint monsters). */
export function roomCreaturesForScene(
    game: GameRecord,
    anchorSlot: number
): RoomCreatureForScene[] {
    const roomId = resolveAnchorRoomId(game, anchorSlot);
    const map = game.dnd.explorationMap;
    if (!roomId) return [];

    const fromPresences = map?.presences?.[roomId] ?? [];
    if (fromPresences.length > 0) {
        return fromPresences.map((p) => ({
            entityId: p.entityId,
            label: p.label,
            count: Math.max(1, p.count ?? 1)
        }));
    }

    const levelState = getActiveLevelState(game);
    if (!levelState) return [];

    const out: RoomCreatureForScene[] = [];
    for (const entity of levelState.blueprint.entities) {
        if (entity.roomId !== roomId || entity.kind !== 'monster') continue;
        const state = levelState.revealState.entityStates[entity.id] ?? 'hidden';
        if (state === 'defeated' || state === 'hidden') continue;
        out.push({
            entityId: entity.entityId ?? entity.id,
            label: entity.label,
            count: Math.max(1, entity.count ?? 1)
        });
    }
    return out;
}

export function roomHasStructuredCreatures(game: GameRecord, anchorSlot: number): boolean {
    return roomCreaturesForScene(game, anchorSlot).length > 0;
}

function creatureRegistryIds(creature: RoomCreatureForScene): string[] {
    const ids = [creature.entityId, normalizeVisualEntityId(creature.label)];
    return [...new Set(ids.filter(Boolean))];
}

/** NPC visual refs allowed in this room (no prompt substring guessing). */
export function matchedNpcEntitiesForRoom(
    game: GameRecord,
    anchorSlot: number,
    presentPcIds: Set<string>
): VisualEntity[] {
    const registry = game.dnd.visualRegistry;
    if (!registry) return [];

    const allowed = new Set<string>();
    for (const creature of roomCreaturesForScene(game, anchorSlot)) {
        for (const id of creatureRegistryIds(creature)) {
            allowed.add(id);
        }
    }
    if (allowed.size === 0) return [];

    return Object.values(registry)
        .filter((e) => !presentPcIds.has(e.id) && allowed.has(e.id))
        .sort((a, b) => (a.lastSeenAt ?? 0) - (b.lastSeenAt ?? 0));
}

export function formatRoomCreaturesForSceneImage(
    game: GameRecord,
    anchorSlot: number
): string | undefined {
    const creatures = roomCreaturesForScene(game, anchorSlot);
    if (creatures.length === 0) return undefined;

    const registry = game.dnd.visualRegistry;
    const parts = creatures.map((c) => {
        const count = Math.max(1, c.count);
        const countPhrase = count > 1 ? `${c.label} ×${count}` : `1 ${c.label}`;
        const reg =
            registry?.[c.entityId] ??
            registry?.[normalizeVisualEntityId(c.label)];
        const look = reg?.appearance?.trim();
        return look ? `${countPhrase} (${look})` : countPhrase;
    });

    return (
        `Creatures in this room (authoritative—scene art and composition must include only these; ` +
        `do not add other monster types; a place name like "Orc War Camp" is not creature type): ${parts.join('; ')}`
    );
}

/** Flux often invents extra monsters; lock living enemy count like party headcount. */
export function formatCreatureHeadcountConstraint(
    game: GameRecord,
    anchorSlot: number
): string | undefined {
    const creatures = roomCreaturesForScene(game, anchorSlot);
    if (creatures.length === 0) return undefined;

    const parts = creatures.map((c) => {
        const n = Math.max(1, c.count);
        const label = c.label.trim() || c.entityId;
        if (n === 1) {
            return `exactly 1 living ${label} and no additional living ${label}s`;
        }
        return `exactly ${n} living ${label}s and no additional living ${label}s`;
    });

    return (
        `Enemy headcount (mandatory—image models often invent extra foes): ${parts.join('; ')}. ` +
        `Do not depict more living enemies than listed. A slain enemy may lie dead only when the scene description mentions it.`
    );
}
