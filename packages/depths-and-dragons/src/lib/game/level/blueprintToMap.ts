import type {
    AuthoredTileGrid,
    BlueprintEntity,
    CampaignLevelState,
    EntityRuntimeState,
    ExplorationMap,
    LevelBlueprint,
    LevelDefinition,
    LevelRevealState,
    MapConnection,
    MapEntityMarker,
    MapLandmark,
    MapLocation,
    MapPresence,
    MapRegion,
    MapRegionAppearance,
    ScenarioLevelConstraints
} from '../types';
import { levelDefinitionFor } from './levelConstraints';
import {
    GRID_WIDTH,
    GRID_HEIGHT,
    TILE_DOOR,
    TILE_FLOOR,
    TILE_VOID,
    TILE_WALL,
    carveDirectedConnection,
    carveOpenOutdoorConnection,
    createEmptyGrid,
    getTile,
    recordDoorTile,
    regionCenter,
    setTile
} from '../map/explorationMapGrid';
import { connectionKey } from '../map/mapDirections';
import { carveLandmarksIntoRegion } from '../map/mapLandmarks';

const DEFAULT_FEET_PER_SQUARE = 5;
const OUTDOOR_FEET_PER_SQUARE = 10;

function feetPerSquareForLevel(def: LevelDefinition): number {
    return def.feetPerSquare ?? (def.kind === 'dungeon' ? DEFAULT_FEET_PER_SQUARE : OUTDOOR_FEET_PER_SQUARE);
}

function roomToGridSize(widthFt: number, heightFt: number, feetPerSquare: number): { w: number; h: number } {
    return {
        w: Math.max(3, Math.round(widthFt / feetPerSquare)),
        h: Math.max(3, Math.round(heightFt / feetPerSquare))
    };
}

function initialEntityState(kind: BlueprintEntity['kind']): EntityRuntimeState {
    if (kind === 'monster') return 'active';
    if (kind === 'trap' || kind === 'secretDoor' || kind === 'tunnel') return 'hidden';
    return 'discovered';
}

export function createInitialRevealState(
    startingRoomId: string,
    memberSlots: number[],
    entities: BlueprintEntity[]
): LevelRevealState {
    const entityStates: Record<string, EntityRuntimeState> = {};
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

function blueprintTileScale(kind: LevelDefinition['kind']): { x: number; y: number } {
    if (kind === 'outdoor' || kind === 'town') return { x: 6, y: 5 };
    return { x: 6, y: 5 };
}

/**
 * Pre-compute the grid dimensions and adjusted center required to fit all
 * blueprint rooms without clipping. Rooms placed near or beyond the default
 * 80×80 boundary (common when exploring south) would otherwise be silently
 * clipped by setTile, producing a room with no visible tiles and an invisible
 * player marker.
 */
function computeBlueprintGridLayout(
    rooms: LevelBlueprint['rooms'],
    feetPerSquare: number,
    tileScale: { x: number; y: number }
): { width: number; height: number; center: { x: number; y: number } } {
    const nominalCenter = { x: Math.floor(GRID_WIDTH / 2), y: Math.floor(GRID_HEIGHT / 2) };
    if (rooms.length === 0) {
        return { width: GRID_WIDTH, height: GRID_HEIGHT, center: nominalCenter };
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const room of rooms) {
        const size = roomToGridSize(room.widthFt, room.heightFt, feetPerSquare);
        const rx = nominalCenter.x + Math.round(room.x * tileScale.x) - Math.floor(size.w / 2);
        const ry = nominalCenter.y + Math.round(room.y * tileScale.y) - Math.floor(size.h / 2);
        minX = Math.min(minX, rx - 2);
        minY = Math.min(minY, ry - 2);
        maxX = Math.max(maxX, rx + size.w + 2);
        maxY = Math.max(maxY, ry + size.h + 2);
    }

    const margin = 5;
    const offsetX = minX < margin ? margin - minX : 0;
    const offsetY = minY < margin ? margin - minY : 0;
    return {
        width: Math.max(GRID_WIDTH, maxX + offsetX + margin),
        height: Math.max(GRID_HEIGHT, maxY + offsetY + margin),
        center: { x: nominalCenter.x + offsetX, y: nominalCenter.y + offsetY }
    };
}

function placeRoomOnGrid(
    map: ExplorationMap,
    roomId: string,
    graphX: number,
    graphY: number,
    size: { w: number; h: number },
    gridCenter: { x: number; y: number },
    tileScale: { x: number; y: number }
): MapRegion {
    const region: MapRegion = {
        x: gridCenter.x + Math.round(graphX * tileScale.x) - Math.floor(size.w / 2),
        y: gridCenter.y + Math.round(graphY * tileScale.y) - Math.floor(size.h / 2),
        w: size.w,
        h: size.h
    };
    if (!map.regions) map.regions = {};
    map.regions[roomId] = region;
    if (!map.grid) map.grid = createEmptyGrid();
    for (let ty = region.y; ty < region.y + region.h; ty++) {
        for (let tx = region.x; tx < region.x + region.w; tx++) {
            setTile(map.grid, tx, ty, TILE_FLOOR);
        }
    }
    for (let tx = region.x - 1; tx <= region.x + region.w; tx++) {
        setTile(map.grid, tx, region.y - 1, TILE_WALL);
        setTile(map.grid, tx, region.y + region.h, TILE_WALL);
    }
    for (let ty = region.y; ty < region.y + region.h; ty++) {
        setTile(map.grid, region.x - 1, ty, TILE_WALL);
        setTile(map.grid, region.x + region.w, ty, TILE_WALL);
    }
    return region;
}

function entityToLandmark(entity: BlueprintEntity): MapLandmark | null {
    if (entity.kind !== 'landmark') return null;
    const kind = entity.label.toLowerCase();
    if (kind.includes('ravine')) return { kind: 'ravine', orientation: 'ew' };
    if (kind.includes('tree')) return { kind: 'tree' };
    if (kind.includes('water') || kind.includes('stream')) return { kind: 'water', orientation: 'ew' };
    if (kind.includes('stair')) return { kind: 'stairs' };
    return { kind: 'stairs' };
}

function entityToPresence(entity: BlueprintEntity): MapPresence | null {
    if (entity.kind !== 'monster') return null;
    return {
        entityId: entity.entityId ?? entity.id,
        label: entity.label,
        count: Math.max(1, entity.count ?? 1)
    };
}

function entityToMarker(entity: BlueprintEntity, state: EntityRuntimeState): MapEntityMarker {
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
    const start = roomIds[0] ?? 'start';
    const reveal = createInitialRevealState(start, memberSlots, blueprint.entities);
    reveal.revealedRoomIds = [...roomIds];
    for (const slot of memberSlots) {
        reveal.revealedBySlot[String(slot)] = [...roomIds];
    }
    return reveal;
}

function applyAuthoredTileGrid(map: ExplorationMap, authored: AuthoredTileGrid): void {
    map.grid = {
        width: authored.width,
        height: authored.height,
        tiles: [...authored.tiles]
    };
    map.regions = { ...authored.regions };
    map.doorTiles = authored.doorTiles ? { ...authored.doorTiles } : {};
}

function carveProceduralTileLayer(
    map: ExplorationMap,
    blueprint: LevelBlueprint,
    constraints: ScenarioLevelConstraints,
    revealState: LevelRevealState
): void {
    const levelDef = levelDefinitionFor(constraints, blueprint.levelId);
    const feetPerSquare = feetPerSquareForLevel(levelDef);
    const tileScale = blueprintTileScale(levelDef.kind);
    const { width: gridWidth, height: gridHeight, center: gridCenter } =
        computeBlueprintGridLayout(blueprint.rooms, feetPerSquare, tileScale);

    map.grid = {
        width: gridWidth,
        height: gridHeight,
        tiles: new Array(gridWidth * gridHeight).fill(TILE_VOID)
    };
    map.regions = {};
    map.doorTiles = {};

    for (const room of blueprint.rooms) {
        const size = roomToGridSize(room.widthFt, room.heightFt, feetPerSquare);
        placeRoomOnGrid(map, room.id, room.x, room.y, size, gridCenter, tileScale);
    }

    const outdoorLevel = levelDef.kind === 'outdoor' || levelDef.kind === 'town';
    const regionAppearance = map.regionAppearance ?? {};
    if (map.grid && map.regions) {
        for (const conn of blueprint.connections) {
            const parentRegion = map.regions[conn.from];
            const childRegion = map.regions[conn.to];
            if (!parentRegion || !childRegion) continue;
            const openOutdoor =
                outdoorLevel ||
                (regionAppearance[conn.from] === 'outdoor' &&
                    regionAppearance[conn.to] === 'outdoor' &&
                    conn.doorOpen);
            const door = openOutdoor
                ? carveOpenOutdoorConnection(
                      map.grid,
                      parentRegion,
                      childRegion,
                      conn.direction
                  )
                : carveDirectedConnection(
                      map.grid,
                      parentRegion,
                      childRegion,
                      conn.direction
                  );
            if (!openOutdoor) {
                recordDoorTile(map, conn.from, conn.to, door.x, door.y);
                if (conn.secret) {
                    setTile(map.grid, door.x, door.y, TILE_DOOR);
                }
            }
        }
    }

    for (const entity of blueprint.entities) {
        const landmark = entityToLandmark(entity);
        if (!landmark) continue;
        map.landmarks![entity.roomId] = [...(map.landmarks![entity.roomId] ?? []), landmark];
        const region = map.regions?.[entity.roomId];
        if (region && map.grid) {
            carveLandmarksIntoRegion(map.grid, region, [landmark]);
        }
    }
}

/** Bake procedural carving into a static tile grid (for map authoring pipeline). */
export function bakeAuthoredTileGrid(
    blueprint: LevelBlueprint,
    constraints: ScenarioLevelConstraints
): AuthoredTileGrid {
    const revealState = fullRevealForBake(blueprint, [0]);
    const levelDef = levelDefinitionFor(constraints, blueprint.levelId);
    const locations: Record<string, MapLocation> = {};
    const regionAppearance: Record<string, MapRegionAppearance> = {};
    for (const room of blueprint.rooms) {
        locations[room.id] = { id: room.id, label: room.label, x: room.x, y: room.y };
        regionAppearance[room.id] = room.appearance;
    }
    const map: ExplorationMap = {
        locations,
        connections: blueprint.connections.map((c) => ({
            from: c.from,
            to: c.to,
            doorOpen: c.doorOpen
        })),
        positions: {},
        exploredBySlot: {},
        grid: createEmptyGrid(),
        regions: {},
        doorTiles: {},
        presences: {},
        landmarks: {},
        regionAppearance,
        entityMarkers: {},
        blueprintLevelId: blueprint.levelId
    };
    carveProceduralTileLayer(map, blueprint, constraints, revealState);
    return {
        width: map.grid!.width,
        height: map.grid!.height,
        tiles: [...map.grid!.tiles],
        regions: { ...map.regions! },
        doorTiles: map.doorTiles && Object.keys(map.doorTiles).length > 0 ? { ...map.doorTiles } : undefined
    };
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

function depthForLevelKind(kind: LevelDefinition['kind']): number {
    if (kind === 'outdoor' || kind === 'town') return 0;
    return -1;
}

export function depthForLevelId(
    constraints: ScenarioLevelConstraints,
    levelId: string
): number {
    const dungeonLevels = constraints.levels.filter((l) => l.kind === 'dungeon');
    const def = levelDefinitionFor(constraints, levelId);
    if (def.kind !== 'dungeon') return 0;
    const index = dungeonLevels.findIndex((l) => l.id === levelId);
    return index >= 0 ? -(index + 1) : -1;
}

function openDoorConnectionsBetweenRevealedRooms(
    map: ExplorationMap,
    blueprint: LevelBlueprint,
    revealedRoomIds: string[]
): void {
    const revealed = new Set(revealedRoomIds);
    for (const conn of map.connections) {
        if (!revealed.has(conn.from) || !revealed.has(conn.to)) continue;
        const bpConn = blueprint.connections.find(
            (c) =>
                (c.from === conn.from && c.to === conn.to) ||
                (c.from === conn.to && c.to === conn.from)
        );
        if (bpConn?.secret) continue;
        conn.doorOpen = true;
    }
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
    openDoorConnectionsBetweenRevealedRooms(
        map,
        levelState.blueprint,
        levelState.revealState.revealedRoomIds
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

export function revealedRoomIdsForSlot(revealState: LevelRevealState, slot: number): string[] {
    const key = String(slot);
    return revealState.revealedBySlot[key] ?? revealState.revealedRoomIds;
}

export function isRoomRevealed(revealState: LevelRevealState, roomId: string, slot?: number): boolean {
    if (slot != null) {
        return revealedRoomIdsForSlot(revealState, slot).includes(roomId);
    }
    return revealState.revealedRoomIds.includes(roomId);
}

export function entityMarkerPosition(
    region: MapRegion,
    index: number,
    total: number
): { x: number; y: number } {
    const c = regionCenter(region);
    const spread = (index - (total - 1) / 2) * 0.6;
    return { x: c.x + spread, y: c.y - 0.75 };
}

export function visibleEntityMarkersForRoom(
    map: ExplorationMap,
    roomId: string,
    slot: number
): MapEntityMarker[] {
    const explored = map.exploredBySlot[String(slot)] ?? [];
    if (!explored.includes(roomId)) return [];
    return (map.entityMarkers?.[roomId] ?? []).filter((m) => m.state !== 'hidden');
}

export function syncExploredFromReveal(map: ExplorationMap, revealState: LevelRevealState): void {
    for (const slotKey of Object.keys(map.exploredBySlot)) {
        map.exploredBySlot[slotKey] = [
            ...new Set([
                ...(map.exploredBySlot[slotKey] ?? []),
                ...(revealState.revealedBySlot[slotKey] ?? revealState.revealedRoomIds)
            ])
        ];
    }
}

export function connectionExists(map: ExplorationMap, from: string, to: string): boolean {
    return map.connections.some(
        (c) => (c.from === from && c.to === to) || (c.from === to && c.to === from)
    );
}

export function findAdjacentRooms(map: ExplorationMap, roomId: string): string[] {
    return map.connections
        .filter((c) => c.from === roomId || c.to === roomId)
        .map((c) => (c.from === roomId ? c.to : c.from));
}

export { connectionKey };
