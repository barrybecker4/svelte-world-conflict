import type {
    LevelBlueprint,
    LevelDefinition,
    LevelRevealState,
    BlueprintEntity,
    ScenarioLevelConstraints
} from '../types';
import type {
    ExplorationMap,
    MapLandmark,
    MapLocation,
    MapRegion,
    MapRegionAppearance
} from '../../map/types';
import { levelDefinitionFor } from '../constraints/levelConstraints';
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
    recordDoorTile,
    setTile
} from '../../map/explorationMapGrid';
import { carveLandmarksIntoRegion } from '../../map/mapLandmarks';

function entityToLandmark(entity: BlueprintEntity): MapLandmark | null {
    if (entity.kind !== 'landmark') return null;
    const kind = entity.label.toLowerCase();
    if (kind.includes('ravine')) return { kind: 'ravine', orientation: 'ew' };
    if (kind.includes('tree')) return { kind: 'tree' };
    if (kind.includes('water') || kind.includes('stream')) return { kind: 'water', orientation: 'ew' };
    if (kind.includes('stair')) return { kind: 'stairs' };
    return { kind: 'stairs' };
}

const DEFAULT_FEET_PER_SQUARE = 5;
const OUTDOOR_FEET_PER_SQUARE = 10;
const BLUEPRINT_TILE_SCALE = { x: 6, y: 5 };

function feetPerSquareForLevel(def: LevelDefinition): number {
    return def.feetPerSquare ?? (def.kind === 'dungeon' ? DEFAULT_FEET_PER_SQUARE : OUTDOOR_FEET_PER_SQUARE);
}

function roomToGridSize(widthFt: number, heightFt: number, feetPerSquare: number): { w: number; h: number } {
    return {
        w: Math.max(3, Math.round(widthFt / feetPerSquare)),
        h: Math.max(3, Math.round(heightFt / feetPerSquare))
    };
}

export function computeBlueprintGridLayout(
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

function carveBlueprintRooms(
    map: ExplorationMap,
    blueprint: LevelBlueprint,
    feetPerSquare: number,
    gridCenter: { x: number; y: number },
    tileScale: { x: number; y: number }
): void {
    for (const room of blueprint.rooms) {
        const size = roomToGridSize(room.widthFt, room.heightFt, feetPerSquare);
        placeRoomOnGrid(map, room.id, room.x, room.y, size, gridCenter, tileScale);
    }
}

function carveBlueprintConnections(
    map: ExplorationMap,
    blueprint: LevelBlueprint,
    constraints: ScenarioLevelConstraints
): void {
    const levelDef = levelDefinitionFor(constraints, blueprint.levelId);
    const outdoorLevel = levelDef.kind === 'outdoor' || levelDef.kind === 'town';
    const regionAppearance = map.regionAppearance ?? {};
    if (!map.grid || !map.regions) return;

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
            ? carveOpenOutdoorConnection(map.grid, parentRegion, childRegion, conn.direction)
            : carveDirectedConnection(map.grid, parentRegion, childRegion, conn.direction);
        if (!openOutdoor) {
            recordDoorTile(map, conn.from, conn.to, door.x, door.y);
            if (conn.secret) {
                setTile(map.grid, door.x, door.y, TILE_DOOR);
            }
        }
    }
}

function applyBlueprintLandmarks(map: ExplorationMap, blueprint: LevelBlueprint): void {
    if (!map.landmarks) map.landmarks = {};
    for (const entity of blueprint.entities) {
        const landmark = entityToLandmark(entity);
        if (!landmark) continue;
        map.landmarks[entity.roomId] = [...(map.landmarks[entity.roomId] ?? []), landmark];
        const region = map.regions?.[entity.roomId];
        if (region && map.grid) {
            carveLandmarksIntoRegion(map.grid, region, [landmark]);
        }
    }
}

export function carveProceduralTileLayer(
    map: ExplorationMap,
    blueprint: LevelBlueprint,
    constraints: ScenarioLevelConstraints,
    _revealState: LevelRevealState
): void {
    const levelDef = levelDefinitionFor(constraints, blueprint.levelId);
    const feetPerSquare = feetPerSquareForLevel(levelDef);
    const tileScale = BLUEPRINT_TILE_SCALE;
    const { width: gridWidth, height: gridHeight, center: gridCenter } =
        computeBlueprintGridLayout(blueprint.rooms, feetPerSquare, tileScale);

    map.grid = {
        width: gridWidth,
        height: gridHeight,
        tiles: new Array(gridWidth * gridHeight).fill(TILE_VOID)
    };
    map.regions = {};
    map.doorTiles = {};

    carveBlueprintRooms(map, blueprint, feetPerSquare, gridCenter, tileScale);
    carveBlueprintConnections(map, blueprint, constraints);
    applyBlueprintLandmarks(map, blueprint);
}

export function createBakeExplorationMapStub(
    blueprint: LevelBlueprint,
    constraints: ScenarioLevelConstraints
): ExplorationMap {
    const locations: Record<string, MapLocation> = {};
    const regionAppearance: Record<string, MapRegionAppearance> = {};
    for (const room of blueprint.rooms) {
        locations[room.id] = { id: room.id, label: room.label, x: room.x, y: room.y };
        regionAppearance[room.id] = room.appearance;
    }
    return {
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
}
