import type { MapDirection } from '../map/mapDirections';
import type {
    BlueprintRoom,
    CampaignLevelState,
    GameRecord,
    ScenarioLevelConstraints
} from '../types';
import { blueprintGraphNeighbors, blueprintNeighbors, type BlueprintNeighbor } from './blueprintMovementGraph';
import { pathMovementBlockReason, type MovementBlockReason } from './blueprintMovementBlock';

export const OPPOSITE: Record<MapDirection, MapDirection> = {
    n: 's',
    s: 'n',
    e: 'w',
    w: 'e'
};

export const DIR_VECTOR: Record<MapDirection, { dx: number; dy: number }> = {
    n: { dx: 0, dy: -1 },
    s: { dx: 0, dy: 1 },
    e: { dx: 1, dy: 0 },
    w: { dx: -1, dy: 0 }
};

export interface DirectionalMoveResult {
    /** Destination room when a connection exists in that direction (even if blocked). */
    roomId?: string;
    blocked?: MovementBlockReason;
}

function layoutTowardDirection(dx: number, dy: number, direction: MapDirection): boolean {
    const vec = DIR_VECTOR[direction];
    return dx * vec.dx + dy * vec.dy > 0.05;
}

export function layoutDisplacementAligned(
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
