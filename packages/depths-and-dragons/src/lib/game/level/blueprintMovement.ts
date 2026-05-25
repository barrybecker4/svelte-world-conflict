import type { MapDirection } from '../map/mapDirections';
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

/** Pick the linked room that lies in the requested compass direction on the blueprint layout. */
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
    let bestDot = 0;
    for (const id of candidateIds) {
        const room = rooms.find((r) => r.id === id);
        if (!room) continue;
        const dx = room.x - from.x;
        const dy = room.y - from.y;
        if (!layoutDisplacementAligned(dx, dy, direction)) continue;
        const dot = dx * vec.dx + dy * vec.dy;
        if (dot > bestDot) {
            bestDot = dot;
            bestId = id;
        }
    }
    return bestId;
}

function neighborByCompassMetadata(
    neighbors: BlueprintNeighbor[],
    direction: MapDirection
): string | undefined {
    return neighbors.find((n) => n.direction === direction)?.roomId;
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
    const neighbors = blueprintNeighbors(constraints, levelId, fromRoomId);
    if (neighbors.length === 0) {
        return { blocked: 'level_edge' };
    }

    const directIds = neighbors.map((n) => n.roomId);
    const targetId =
        neighborByCompassMetadata(neighbors, direction) ??
        roomInDirectionByLayout(
            levelState.blueprint.rooms,
            fromRoomId,
            direction,
            directIds
        );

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

/** All graph exits from a room with passability for map UI or prompts. */
export function listBlueprintExits(
    game: GameRecord,
    levelState: CampaignLevelState,
    constraints: ScenarioLevelConstraints,
    levelId: string,
    fromRoomId: string
): BlueprintExit[] {
    const neighbors = blueprintNeighbors(constraints, levelId, fromRoomId);
    const rooms = levelState.blueprint.rooms;
    const byLayout = (['n', 's', 'e', 'w'] as const).map((dir) => ({
        dir,
        id: roomInDirectionByLayout(
            rooms,
            fromRoomId,
            dir,
            neighbors.map((n) => n.roomId)
        )
    }));

    return neighbors.map((n) => {
        let direction = n.direction;
        if (!direction) {
            const match = byLayout.find((b) => b.id === n.roomId);
            direction = match?.dir;
        }
        const block = movementBlockReason(game, levelState, constraints, levelId, fromRoomId, n.roomId);
        return {
            roomId: n.roomId,
            direction,
            blocked: block !== undefined,
            blockReason: block
        };
    });
}
