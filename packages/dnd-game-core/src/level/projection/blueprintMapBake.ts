import type {
    AuthoredTileGrid,
    BlueprintEntity,
    EntityRuntimeState,
    LevelBlueprint,
    LevelRevealState,
    ScenarioLevelConstraints
} from '../types';
import type { ExplorationMap, MapLandmark, MapPresence, MapEntityMarker } from '../../map/types';
import {
    carveProceduralTileLayer,
    createBakeExplorationMapStub
} from './blueprintMapCarve';

export { computeBlueprintGridLayout, carveProceduralTileLayer } from './blueprintMapCarve';

export function initialEntityState(kind: BlueprintEntity['kind']): EntityRuntimeState {
    if (kind === 'monster') return 'active';
    if (kind === 'trap' || kind === 'secretDoor' || kind === 'tunnel') return 'hidden';
    return 'discovered';
}

export function entityToLandmark(entity: BlueprintEntity): MapLandmark | null {
    if (entity.kind !== 'landmark') return null;
    const kind = entity.label.toLowerCase();
    if (kind.includes('ravine')) return { kind: 'ravine', orientation: 'ew' };
    if (kind.includes('tree')) return { kind: 'tree' };
    if (kind.includes('water') || kind.includes('stream')) return { kind: 'water', orientation: 'ew' };
    if (kind.includes('stair')) return { kind: 'stairs' };
    return { kind: 'stairs' };
}

export function entityToPresence(entity: BlueprintEntity): MapPresence | null {
    if (entity.kind !== 'monster') return null;
    return {
        entityId: entity.entityId ?? entity.id,
        label: entity.label,
        count: Math.max(1, entity.count ?? 1)
    };
}

export function entityToMarker(entity: BlueprintEntity, state: EntityRuntimeState): MapEntityMarker {
    return {
        entityId: entity.id,
        kind: entity.kind,
        label: entity.label,
        state
    };
}

function fullRevealForBake(
    blueprint: LevelBlueprint,
    memberSlots: number[]
): LevelRevealState {
    const roomIds = blueprint.rooms.map((r) => r.id);
    const entityStates: Record<string, EntityRuntimeState> = {};
    for (const entity of blueprint.entities) {
        entityStates[entity.id] = initialEntityState(entity.kind);
    }
    const revealedBySlot: Record<string, string[]> = {};
    for (const slot of memberSlots) {
        revealedBySlot[String(slot)] = [...roomIds];
    }
    return {
        revealedRoomIds: [...roomIds],
        revealedBySlot,
        entityStates
    };
}

export function applyAuthoredTileGrid(map: ExplorationMap, authored: AuthoredTileGrid): void {
    map.grid = {
        width: authored.width,
        height: authored.height,
        tiles: [...authored.tiles]
    };
    map.regions = { ...authored.regions };
    map.doorTiles = authored.doorTiles ? { ...authored.doorTiles } : {};
}

export function bakeAuthoredTileGrid(
    blueprint: LevelBlueprint,
    constraints: ScenarioLevelConstraints
): AuthoredTileGrid {
    const revealState = fullRevealForBake(blueprint, [0]);
    const map = createBakeExplorationMapStub(blueprint, constraints);
    carveProceduralTileLayer(map, blueprint, constraints, revealState);
    return {
        width: map.grid!.width,
        height: map.grid!.height,
        tiles: [...map.grid!.tiles],
        regions: { ...map.regions! },
        doorTiles: map.doorTiles && Object.keys(map.doorTiles).length > 0 ? { ...map.doorTiles } : undefined
    };
}
