import { regionCenter } from '../map/explorationMapGrid';
import { inferConnectDirectionFromCoords, type MapDirection } from '../map/mapDirections';
import type {
    BlueprintConnection,
    BlueprintRoom,
    CampaignLevelState,
    ExplorationMap,
    GameRecord,
    LevelBlueprint,
    ScenarioLevelConstraints
} from '../types';
import { adjacenciesForLevel, roomsOnShortestPath } from './levelConstraints';

const OPPOSITE: Record<MapDirection, MapDirection> = {
    n: 's',
    s: 'n',
    e: 'w',
    w: 'e'
};

const DIR_VECTOR: Record<MapDirection, { dx: number; dy: number }> = {
    n: { dx: 0, dy: -1 },
    s: { dx: 0, dy: 1 },
    e: { dx: 1, dy: 0 },
    w: { dx: -1, dy: 0 }
};

/** Why a directional move into a pre-generated room was rejected. */
export type MovementBlockReason = 'closed_door' | 'secret_passage' | 'impassable' | 'level_edge';

export interface BlueprintNeighbor {
    roomId: string;
    direction?: MapDirection;
}

export interface BlueprintExit extends BlueprintNeighbor {
    blocked: boolean;
    blockReason?: MovementBlockReason;
}

export interface DirectionalMoveResult {
    /** Destination room when a connection exists in that direction (even if blocked). */
    roomId?: string;
    blocked?: MovementBlockReason;
}

export function blueprintNeighbors(
    constraints: ScenarioLevelConstraints,
    levelId: string,
    fromRoomId: string
): BlueprintNeighbor[] {
    const adjacencies = adjacenciesForLevel(constraints, levelId);
    const out: BlueprintNeighbor[] = [];
    for (const a of adjacencies) {
        if (a.from === fromRoomId) {
            out.push({ roomId: a.to, direction: a.direction });
        } else if (a.to === fromRoomId) {
            out.push({
                roomId: a.from,
                direction: a.direction ? OPPOSITE[a.direction] : undefined
            });
        }
    }
    return out;
}

/** Constraint adjacencies plus any extra edges from the generated blueprint graph. */
export function blueprintGraphNeighbors(
    blueprint: LevelBlueprint,
    constraints: ScenarioLevelConstraints,
    levelId: string,
    fromRoomId: string
): BlueprintNeighbor[] {
    const byRoom = new Map<string, BlueprintNeighbor>();
    for (const n of blueprintNeighbors(constraints, levelId, fromRoomId)) {
        byRoom.set(n.roomId, n);
    }
    for (const conn of blueprint.connections) {
        const other =
            conn.from === fromRoomId ? conn.to : conn.to === fromRoomId ? conn.from : undefined;
        if (!other || byRoom.has(other)) continue;
        const adj = requiredAdjacency(constraints, levelId, fromRoomId, other);
        const direction =
            conn.direction ??
            (adj?.from === fromRoomId
                ? adj.direction
                : adj?.to === fromRoomId && adj.direction
                  ? OPPOSITE[adj.direction]
                  : undefined);
        byRoom.set(other, { roomId: other, direction });
    }
    return [...byRoom.values()];
}

function findBlueprintConnection(
    blueprint: LevelBlueprint,
    fromRoomId: string,
    toRoomId: string
): BlueprintConnection | undefined {
    return blueprint.connections.find(
        (c) =>
            (c.from === fromRoomId && c.to === toRoomId) ||
            (c.from === toRoomId && c.to === fromRoomId)
    );
}

function requiredAdjacency(
    constraints: ScenarioLevelConstraints,
    levelId: string,
    fromRoomId: string,
    toRoomId: string
) {
    return adjacenciesForLevel(constraints, levelId).find(
        (a) =>
            (a.from === fromRoomId && a.to === toRoomId) ||
            (a.from === toRoomId && a.to === fromRoomId)
    );
}

function mapConnectionOpen(
    map: ExplorationMap | undefined,
    fromRoomId: string,
    toRoomId: string
): boolean | undefined {
    if (!map) return undefined;
    const conn = map.connections.find(
        (c) =>
            (c.from === fromRoomId && c.to === toRoomId) ||
            (c.from === toRoomId && c.to === fromRoomId)
    );
    return conn?.doorOpen;
}

function secretPassageBlocks(
    blueprint: LevelBlueprint,
    revealState: CampaignLevelState['revealState'],
    fromRoomId: string,
    toRoomId: string
): boolean {
    const conn = findBlueprintConnection(blueprint, fromRoomId, toRoomId);
    if (!conn?.secret) return false;
    const secretEntities = blueprint.entities.filter(
        (e) =>
            e.kind === 'secretDoor' &&
            (e.roomId === fromRoomId || e.roomId === toRoomId)
    );
    if (secretEntities.length === 0) return true;
    return secretEntities.every((e) => {
        const state = revealState.entityStates[e.id];
        return state !== 'opened' && state !== 'discovered';
    });
}

/**
 * Whether travel along a pre-generated edge is allowed. Open/stairs default passable;
 * doors respect runtime doorOpen; secret edges need discovery; constraints may mark impassable.
 */
export function movementBlockReason(
    game: GameRecord,
    levelState: CampaignLevelState,
    constraints: ScenarioLevelConstraints,
    levelId: string,
    fromRoomId: string,
    toRoomId: string,
    options?: { allowTraversal?: boolean }
): MovementBlockReason | undefined {
    const adj = requiredAdjacency(constraints, levelId, fromRoomId, toRoomId);
    if (adj?.passable === false) {
        return 'impassable';
    }

    const blueprint = levelState.blueprint;
    const map = game.dnd.explorationMap;
    const bpConn = findBlueprintConnection(blueprint, fromRoomId, toRoomId);
    if (!bpConn) return 'level_edge';

    if (adj?.connectionType === 'stairs') {
        return undefined;
    }

    if (secretPassageBlocks(blueprint, levelState.revealState, fromRoomId, toRoomId)) {
        return 'secret_passage';
    }

    if (mapConnectionOpen(map, fromRoomId, toRoomId) === false && !options?.allowTraversal) {
        return 'closed_door';
    }

    return undefined;
}

function layoutTowardDirection(dx: number, dy: number, direction: MapDirection): boolean {
    const vec = DIR_VECTOR[direction];
    return dx * vec.dx + dy * vec.dy > 0.05;
}

function layoutDisplacementAligned(
    dx: number,
    dy: number,
    direction: MapDirection
): boolean {
    if (Math.abs(dx) < 0.05 && Math.abs(dy) < 0.05) return false;
    if (!layoutTowardDirection(dx, dy, direction)) return false;
    if (direction === 'n' || direction === 's') {
        if (Math.abs(dy) < Math.abs(dx)) return false;
        return true;
    }
    if (Math.abs(dx) < Math.abs(dy)) return false;
    return true;
}

/** Nearest linked room in the requested compass direction on the blueprint layout. */
export function roomInDirectionByLayout(
    rooms: BlueprintRoom[],
    fromRoomId: string,
    direction: MapDirection,
    candidateIds: string[]
): string | undefined {
    const from = rooms.find((r) => r.id === fromRoomId);
    if (!from) return undefined;
    const vec = DIR_VECTOR[direction];
    let bestId: string | undefined;
    let bestDist = Infinity;
    for (const id of candidateIds) {
        const room = rooms.find((r) => r.id === id);
        if (!room) continue;
        const dx = room.x - from.x;
        const dy = room.y - from.y;
        if (!layoutDisplacementAligned(dx, dy, direction)) continue;
        const dot = dx * vec.dx + dy * vec.dy;
        if (dot <= 0) continue;
        const dist = dx * dx + dy * dy;
        if (dist < bestDist) {
            bestDist = dist;
            bestId = id;
        }
    }
    return bestId;
}

function neighborInCompassDirection(
    neighbors: BlueprintNeighbor[],
    rooms: BlueprintRoom[],
    fromRoomId: string,
    direction: MapDirection
): string | undefined {
    const matching = neighbors
        .filter((n) => n.direction === direction)
        .map((n) => n.roomId)
        .sort();
    if (matching.length === 0) return undefined;
    if (matching.length === 1) return matching[0];
    const byLayout = roomInDirectionByLayout(rooms, fromRoomId, direction, matching);
    if (byLayout) return byLayout;
    // Mirrored map variants flip layout x/y but keep constraint compass tags.
    return matching[0];
}

function layoutScoreToward(dx: number, dy: number, direction: MapDirection): number {
    if (!layoutTowardDirection(dx, dy, direction)) return -Infinity;
    switch (direction) {
        case 'n':
            return -dy;
        case 's':
            return dy;
        case 'e':
            return dx;
        case 'w':
            return -dx;
    }
}

/** Furthest pre-generated room reachable within a few hops that lies in the given compass direction. */
export function roomInDirectionReachable(
    rooms: BlueprintRoom[],
    constraints: ScenarioLevelConstraints,
    levelId: string,
    fromRoomId: string,
    direction: MapDirection,
    maxHops = 4
): string | undefined {
    const from = rooms.find((r) => r.id === fromRoomId);
    if (!from) return undefined;
    let bestId: string | undefined;
    let bestScore = -Infinity;
    const visited = new Set<string>([fromRoomId]);
    const queue: Array<{ id: string; hops: number }> = [{ id: fromRoomId, hops: 0 }];
    while (queue.length > 0) {
        const { id, hops } = queue.shift()!;
        if (hops > 0 && hops <= maxHops) {
            const room = rooms.find((r) => r.id === id);
            if (room) {
                const dx = room.x - from.x;
                const dy = room.y - from.y;
                const score = layoutScoreToward(dx, dy, direction);
                if (score > bestScore) {
                    bestScore = score;
                    bestId = id;
                }
            }
        }
        if (hops >= maxHops) continue;
        for (const n of blueprintNeighbors(constraints, levelId, id)) {
            if (visited.has(n.roomId)) continue;
            visited.add(n.roomId);
            queue.push({ id: n.roomId, hops: hops + 1 });
        }
    }
    return bestId;
}

export function pathMovementBlockReason(
    game: GameRecord,
    levelState: CampaignLevelState,
    constraints: ScenarioLevelConstraints,
    levelId: string,
    fromRoomId: string,
    toRoomId: string,
    options?: { allowTraversal?: boolean }
): MovementBlockReason | undefined {
    const path = roomsOnShortestPath(constraints, levelId, fromRoomId, toRoomId);
    for (let i = 0; i < path.length - 1; i++) {
        const block = movementBlockReason(
            game,
            levelState,
            constraints,
            levelId,
            path[i]!,
            path[i + 1]!,
            options
        );
        if (block) return block;
    }
    return undefined;
}

/**
 * Resolve a one-step move into a pre-generated room in a compass direction.
 * Returns level_edge when no connected room lies that way; otherwise checks explicit blocks.
 */
export function resolveConnectedRoomInDirection(
    game: GameRecord,
    levelState: CampaignLevelState,
    constraints: ScenarioLevelConstraints,
    levelId: string,
    fromRoomId: string,
    direction: MapDirection,
    options?: { allowTraversal?: boolean }
): DirectionalMoveResult {
    const neighbors = blueprintGraphNeighbors(
        levelState.blueprint,
        constraints,
        levelId,
        fromRoomId
    );
    if (neighbors.length === 0) {
        return { blocked: 'level_edge' };
    }

    const rooms = levelState.blueprint.rooms;
    const taggedIds = neighbors
        .filter((n) => n.direction === direction)
        .map((n) => n.roomId);
    if (taggedIds.length === 0) {
        return { blocked: 'level_edge' };
    }

    const targetId = neighborInCompassDirection(neighbors, rooms, fromRoomId, direction);

    if (!targetId) {
        return { blocked: 'level_edge' };
    }

    const block = pathMovementBlockReason(
        game,
        levelState,
        constraints,
        levelId,
        fromRoomId,
        targetId,
        options
    );
    if (block) {
        return { roomId: targetId, blocked: block };
    }

    return { roomId: targetId };
}

/** Every adjacent room from constraints/blueprint graph (multiple exits may share a compass direction). */
export function listBlueprintExits(
    game: GameRecord,
    levelState: CampaignLevelState,
    constraints: ScenarioLevelConstraints,
    levelId: string,
    fromRoomId: string
): BlueprintExit[] {
    const neighbors = blueprintGraphNeighbors(
        levelState.blueprint,
        constraints,
        levelId,
        fromRoomId
    );
    const exits: BlueprintExit[] = [];
    for (const neighbor of neighbors) {
        if (!neighbor.direction) continue;
        const block = pathMovementBlockReason(
            game,
            levelState,
            constraints,
            levelId,
            fromRoomId,
            neighbor.roomId,
            {}
        );
        exits.push({
            roomId: neighbor.roomId,
            direction: neighbor.direction,
            blocked: block !== undefined,
            blockReason: block
        });
    }
    return exits;
}

function layoutPointForRoom(
    map: ExplorationMap | undefined,
    rooms: BlueprintRoom[],
    roomId: string
): { x: number; y: number } | undefined {
    const region = map?.regions?.[roomId];
    if (region) return regionCenter(region);
    const loc = map?.locations[roomId];
    if (loc) return { x: loc.x, y: loc.y };
    const room = rooms.find((r) => r.id === roomId);
    if (room) return { x: room.x, y: room.y };
    return undefined;
}

function exitDisplayDirection(
    map: ExplorationMap | undefined,
    rooms: BlueprintRoom[],
    fromRoomId: string,
    toRoomId: string,
    tagged?: MapDirection
): MapDirection | undefined {
    const fromPoint = layoutPointForRoom(map, rooms, fromRoomId);
    const toPoint = layoutPointForRoom(map, rooms, toRoomId);
    if (fromPoint && toPoint) {
        return inferConnectDirectionFromCoords(fromPoint, toPoint) ?? tagged;
    }
    return tagged;
}

function pickNavigationExitInDirection(
    group: BlueprintExit[],
    map: ExplorationMap | undefined,
    rooms: BlueprintRoom[],
    fromRoomId: string,
    direction: MapDirection
): BlueprintExit {
    const passable = group.filter((e) => !e.blocked);
    const pool = passable.length > 0 ? passable : group;
    if (pool.length === 1) return pool[0]!;
    const fromPoint = layoutPointForRoom(map, rooms, fromRoomId);
    if (fromPoint) {
        const vec = DIR_VECTOR[direction];
        let best: BlueprintExit | undefined;
        let bestDist = Infinity;
        for (const exit of pool) {
            const toPoint = layoutPointForRoom(map, rooms, exit.roomId);
            if (!toPoint) continue;
            const dx = toPoint.x - fromPoint.x;
            const dy = toPoint.y - fromPoint.y;
            if (!layoutDisplacementAligned(dx, dy, direction)) continue;
            const dot = dx * vec.dx + dy * vec.dy;
            if (dot <= 0) continue;
            const dist = dx * dx + dy * dy;
            if (dist < bestDist) {
                bestDist = dist;
                best = exit;
            }
        }
        if (best) return best;
    }
    const byLayout = roomInDirectionByLayout(
        rooms,
        fromRoomId,
        direction,
        pool.map((e) => e.roomId)
    );
    return pool.find((e) => e.roomId === byLayout) ?? pool[0]!;
}

function collapseNavigationExitsByDirection(
    exits: BlueprintExit[],
    map: ExplorationMap | undefined,
    rooms: BlueprintRoom[],
    fromRoomId: string
): BlueprintExit[] {
    const byDir = new Map<MapDirection, BlueprintExit[]>();
    for (const exit of exits) {
        if (!exit.direction) continue;
        const group = byDir.get(exit.direction) ?? [];
        group.push(exit);
        byDir.set(exit.direction, group);
    }
    const order: MapDirection[] = ['n', 's', 'e', 'w'];
    const out: BlueprintExit[] = [];
    for (const dir of order) {
        const group = byDir.get(dir);
        if (!group?.length) continue;
        out.push(pickNavigationExitInDirection(group, map, rooms, fromRoomId, dir));
    }
    return out;
}

/** Map nav / ROOM EXITS: at most one exit per compass direction (tile layout when known). */
export function listBlueprintNavigationExits(
    game: GameRecord,
    levelState: CampaignLevelState,
    constraints: ScenarioLevelConstraints,
    levelId: string,
    fromRoomId: string
): BlueprintExit[] {
    const map = game.dnd.explorationMap;
    const neighbors = blueprintGraphNeighbors(
        levelState.blueprint,
        constraints,
        levelId,
        fromRoomId
    );
    const rooms = levelState.blueprint.rooms;
    const exits: BlueprintExit[] = [];

    for (const neighbor of neighbors) {
        if (!neighbor.direction) continue;
        const displayDir = exitDisplayDirection(
            map,
            rooms,
            fromRoomId,
            neighbor.roomId,
            neighbor.direction
        );
        if (!displayDir) continue;
        const block = pathMovementBlockReason(
            game,
            levelState,
            constraints,
            levelId,
            fromRoomId,
            neighbor.roomId,
            {}
        );
        exits.push({
            roomId: neighbor.roomId,
            direction: displayDir,
            blocked: block !== undefined,
            blockReason: block
        });
    }

    const collapsed = collapseNavigationExitsByDirection(exits, map, rooms, fromRoomId);
    collapsed.sort((a, b) => {
        if (a.blocked !== b.blocked) return a.blocked ? 1 : -1;
        const ai = a.direction ? ['n', 's', 'e', 'w'].indexOf(a.direction) : 4;
        const bi = b.direction ? ['n', 's', 'e', 'w'].indexOf(b.direction) : 4;
        if (ai !== bi) return ai - bi;
        return a.roomId.localeCompare(b.roomId);
    });
    return collapsed;
}
