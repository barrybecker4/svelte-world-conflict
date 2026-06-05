import type { AuthoredTileGrid, LevelBlueprint, ScenarioLevelConstraints } from '../types';
import { adjacenciesForLevel, levelDefinitionFor, roomsForLevel } from '../constraints/levelConstraints';
import { isOpenConnection } from '../shared/connectionUtils';
import { connectionKey } from '../../map/directions/mapDirections';
import { getTile, TILE_DOOR, TILE_FLOOR } from '../../map/explorationMapGrid';

function isPassableTile(tile: number): boolean {
    return tile === TILE_FLOOR || tile === TILE_DOOR;
}

export interface TileValidationIssue {
    code: string;
    message: string;
}

export interface TileValidationResult {
    ok: boolean;
    issues: TileValidationIssue[];
}

function regionHasFloor(grid: AuthoredTileGrid, roomId: string): boolean {
    const region = grid.regions[roomId];
    if (!region) return false;
    for (let ty = region.y; ty < region.y + region.h; ty++) {
        for (let tx = region.x; tx < region.x + region.w; tx++) {
            if (getTile(grid, tx, ty) === TILE_FLOOR) return true;
        }
    }
    return false;
}

function regionsShareFloorTiles(
    grid: AuthoredTileGrid,
    roomA: string,
    roomB: string
): boolean {
    const regA = grid.regions[roomA];
    const regB = grid.regions[roomB];
    if (!regA || !regB) return false;
    for (let ty = regA.y; ty < regA.y + regA.h; ty++) {
        for (let tx = regA.x; tx < regA.x + regA.w; tx++) {
            if (getTile(grid, tx, ty) !== TILE_FLOOR) continue;
            if (tx < regB.x || tx >= regB.x + regB.w || ty < regB.y || ty >= regB.y + regB.h) {
                continue;
            }
            if (getTile(grid, tx, ty) === TILE_FLOOR) return true;
        }
    }
    return false;
}

function floorPathBetween(
    grid: AuthoredTileGrid,
    fromRoomId: string,
    toRoomId: string
): boolean {
    const from = grid.regions[fromRoomId];
    const to = grid.regions[toRoomId];
    if (!from || !to) return false;
    const fromCenter = { x: Math.floor(from.x + from.w / 2), y: Math.floor(from.y + from.h / 2) };
    const toCenter = { x: Math.floor(to.x + to.w / 2), y: Math.floor(to.y + to.h / 2) };
    const visited = new Set<string>();
    const queue: Array<{ x: number; y: number }> = [{ x: fromCenter.x, y: fromCenter.y }];
    while (queue.length > 0) {
        const cur = queue.shift()!;
        const key = `${cur.x},${cur.y}`;
        if (visited.has(key)) continue;
        visited.add(key);
        if (cur.x === toCenter.x && cur.y === toCenter.y) return true;
        const atStart = cur.x === fromCenter.x && cur.y === fromCenter.y;
        const tile = getTile(grid, cur.x, cur.y);
        if (!atStart && !isPassableTile(tile)) {
            continue;
        }
        for (const [dx, dy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1]
        ]) {
            const nx = cur.x + dx;
            const ny = cur.y + dy;
            if (nx < 0 || ny < 0 || nx >= grid.width || ny >= grid.height) continue;
            const nextTile = getTile(grid, nx, ny);
            if (!isPassableTile(nextTile) && !(nx === toCenter.x && ny === toCenter.y)) {
                continue;
            }
            queue.push({ x: nx, y: ny });
        }
    }
    return false;
}

function validateGridDimensions(
    grid: AuthoredTileGrid,
    issues: TileValidationIssue[]
): void {
    const expectedTiles = grid.width * grid.height;
    if (grid.tiles.length !== expectedTiles) {
        issues.push({
            code: 'tile_count',
            message: `tiles length ${grid.tiles.length} != width*height ${expectedTiles}`
        });
    }
}

function validateRequiredRegions(
    grid: AuthoredTileGrid,
    requiredRoomIds: Set<string>,
    issues: TileValidationIssue[]
): void {
    for (const roomId of requiredRoomIds) {
        if (!grid.regions[roomId]) {
            issues.push({
                code: 'missing_region',
                message: `Missing region for required room "${roomId}"`
            });
            continue;
        }
        if (!regionHasFloor(grid, roomId)) {
            issues.push({
                code: 'empty_region',
                message: `Room "${roomId}" region has no floor tiles`
            });
        }
    }
}

function validateUnknownRegions(
    grid: AuthoredTileGrid,
    requiredRoomIds: Set<string>,
    issues: TileValidationIssue[]
): void {
    for (const roomId of Object.keys(grid.regions)) {
        if (!requiredRoomIds.has(roomId)) {
            issues.push({
                code: 'unknown_region',
                message: `Region for unknown room "${roomId}"`
            });
        }
    }
}

function validateNoOverlappingFloors(
    grid: AuthoredTileGrid,
    levelId: string,
    constraints: ScenarioLevelConstraints,
    issues: TileValidationIssue[]
): void {
    const adjPairs = new Set(
        adjacenciesForLevel(constraints, levelId).map((a) => connectionKey(a.from, a.to))
    );
    const regionIds = Object.keys(grid.regions);
    for (let i = 0; i < regionIds.length; i++) {
        for (let j = i + 1; j < regionIds.length; j++) {
            const aId = regionIds[i]!;
            const bId = regionIds[j]!;
            if (adjPairs.has(connectionKey(aId, bId))) continue;
            if (regionsShareFloorTiles(grid, aId, bId)) {
                issues.push({
                    code: 'overlapping_floor',
                    message: `Rooms "${aId}" and "${bId}" share floor tiles`
                });
            }
        }
    }
}

function validateAdjacencyConnectivity(
    grid: AuthoredTileGrid,
    levelId: string,
    constraints: ScenarioLevelConstraints,
    issues: TileValidationIssue[]
): void {
    const levelDef = levelDefinitionFor(constraints, levelId);
    const outdoorStyle = levelDef.kind === 'outdoor' || levelDef.kind === 'town';

    for (const adj of adjacenciesForLevel(constraints, levelId)) {
        const key = connectionKey(adj.from, adj.to);
        const open = isOpenConnection(adj);
        const hasDoor = Boolean(grid.doorTiles?.[key]);
        const hasPath = floorPathBetween(grid, adj.from, adj.to);

        if (open || outdoorStyle) {
            if (!hasPath) {
                issues.push({
                    code: 'missing_open_path',
                    message: `No floor path between connection ${adj.from} -> ${adj.to}`
                });
            }
        } else if (!hasDoor && !hasPath) {
            issues.push({
                code: 'missing_door_tile',
                message: `Missing door tile or floor path for connection ${adj.from} -> ${adj.to}`
            });
        }
    }
}

function validateEntityRegions(
    blueprint: LevelBlueprint,
    grid: AuthoredTileGrid,
    issues: TileValidationIssue[]
): void {
    for (const entity of blueprint.entities) {
        if (!grid.regions[entity.roomId]) {
            issues.push({
                code: 'entity_room',
                message: `Entity "${entity.id}" references room without region "${entity.roomId}"`
            });
        }
    }
}

export function validateAuthoredTileGrid(
    blueprint: LevelBlueprint,
    constraints: ScenarioLevelConstraints,
    grid: AuthoredTileGrid
): TileValidationResult {
    const issues: TileValidationIssue[] = [];
    const levelId = blueprint.levelId;
    const requiredRoomIds = new Set(roomsForLevel(constraints, levelId).map((r) => r.roomId));

    validateGridDimensions(grid, issues);
    validateRequiredRegions(grid, requiredRoomIds, issues);
    validateUnknownRegions(grid, requiredRoomIds, issues);
    validateNoOverlappingFloors(grid, levelId, constraints, issues);
    validateAdjacencyConnectivity(grid, levelId, constraints, issues);
    validateEntityRegions(blueprint, grid, issues);

    return { ok: issues.length === 0, issues };
}
