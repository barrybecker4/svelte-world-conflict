import type {
    BlueprintEntity,
    CampaignLevelState,
    LevelBlueprint,
    LevelDefinition,
    LevelRevealState,
    ScenarioLevelConstraints
} from '../types';
import type {
    ExplorationMap,
    MapConnection,
    MapLocation,
    MapRegionAppearance
} from '../../map/types';
import { levelDefinitionFor } from '../constraints/levelConstraints';
import { createEmptyGrid } from '../../map/grid/gridCore';
import { carveLandmarksIntoRegion } from '../../map/core/mapLandmarks';
import {
    applyAuthoredTileGrid,
    carveProceduralTileLayer,
    entityToLandmark,
    entityToMarker,
    entityToPresence,
    initialEntityState
} from './blueprintMapBake';
import { depthForLevelId } from './blueprintMapReveal';

export function createInitialRevealState(
    startingRoomId: string,
    memberSlots: number[],
    entities: BlueprintEntity[]
): LevelRevealState {
    const entityStates: Record<string, import('../types').EntityRuntimeState> = {};
    for (const entity of entities) {
        entityStates[entity.id] = initialEntityState(entity.kind);
    }
    const revealedBySlot: Record<string, string[]> = {};
    for (const slot of memberSlots) {
        revealedBySlot[String(slot)] = [startingRoomId];
    }
    return {
        revealedRoomIds: [startingRoomId],
        revealedBySlot,
        entityStates
    };
}

function depthForLevelKind(kind: LevelDefinition['kind']): number {
    if (kind === 'outdoor' || kind === 'town') return 0;
    return -1;
}

export function createExplorationMapFromBlueprint(
    blueprint: LevelBlueprint,
    constraints: ScenarioLevelConstraints,
    revealState: LevelRevealState,
    memberSlots: number[],
    options?: { levelDepth?: number }
): ExplorationMap {
    const levelDef = levelDefinitionFor(constraints, blueprint.levelId);
    const depth = options?.levelDepth ?? depthForLevelKind(levelDef.kind);

    const locations: Record<string, MapLocation> = {};
    const regionAppearance: Record<string, MapRegionAppearance> = {};
    const locationLevels: Record<string, number> = {};

    for (const room of blueprint.rooms) {
        locations[room.id] = {
            id: room.id,
            label: room.label,
            x: room.x,
            y: room.y
        };
        regionAppearance[room.id] = room.appearance;
        locationLevels[room.id] = depth;
    }

    const connections: MapConnection[] = blueprint.connections.map((c) => ({
        from: c.from,
        to: c.to,
        doorOpen: c.doorOpen
    }));

    const positions: Record<string, string> = {};
    const exploredBySlot: Record<string, string[]> = {};
    for (const slot of memberSlots) {
        const key = String(slot);
        positions[key] = levelDef.startingRoomId;
        exploredBySlot[key] = [...(revealState.revealedBySlot[key] ?? revealState.revealedRoomIds)];
    }

    const map: ExplorationMap = {
        locations,
        connections,
        positions,
        exploredBySlot,
        grid: createEmptyGrid(),
        regions: {},
        doorTiles: {},
        presences: {},
        landmarks: {},
        regionAppearance,
        locationLevels,
        entityMarkers: {},
        blueprintLevelId: blueprint.levelId
    };

    if (blueprint.authoredTileGrid) {
        applyAuthoredTileGrid(map, blueprint.authoredTileGrid);
    } else {
        carveProceduralTileLayer(map, blueprint, constraints, revealState);
    }

    for (const entity of blueprint.entities) {
        const state = revealState.entityStates[entity.id] ?? initialEntityState(entity.kind);
        const roomRevealed = revealState.revealedRoomIds.includes(entity.roomId);
        if (!roomRevealed && state === 'hidden') continue;

        const landmark = entityToLandmark(entity);
        if (landmark) {
            map.landmarks![entity.roomId] = [...(map.landmarks![entity.roomId] ?? []), landmark];
            if (!blueprint.authoredTileGrid) {
                const region = map.regions?.[entity.roomId];
                if (region && map.grid) {
                    carveLandmarksIntoRegion(map.grid, region, [landmark]);
                }
            }
        }

        const presence = entityToPresence(entity);
        if (presence && state !== 'defeated' && state !== 'hidden') {
            map.presences![entity.roomId] = [...(map.presences![entity.roomId] ?? []), presence];
        }

        if (state !== 'hidden') {
            map.entityMarkers![entity.roomId] = [
                ...(map.entityMarkers![entity.roomId] ?? []),
                entityToMarker(entity, state)
            ];
        }
    }

    return map;
}

export function projectLevelToExplorationMap(
    levelState: CampaignLevelState,
    constraints: ScenarioLevelConstraints,
    memberSlots: number[],
    positions?: Record<string, string>
): ExplorationMap {
    const map = createExplorationMapFromBlueprint(
        levelState.blueprint,
        constraints,
        levelState.revealState,
        memberSlots,
        { levelDepth: depthForLevelId(constraints, levelState.blueprint.levelId) }
    );
    if (positions) {
        for (const [slot, locId] of Object.entries(positions)) {
            if (map.locations[locId]) {
                map.positions[slot] = locId;
                continue;
            }
            const revealedOnLevel = (levelState.revealState.revealedBySlot[slot] ?? []).filter(
                (id) => map.locations[id]
            );
            const fallback = revealedOnLevel[revealedOnLevel.length - 1];
            if (fallback) {
                map.positions[slot] = fallback;
            }
        }
    }
    return map;
}
