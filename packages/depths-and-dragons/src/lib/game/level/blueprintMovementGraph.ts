import type { MapDirection } from '../map/mapDirections';
import type { LevelBlueprint, ScenarioLevelConstraints } from '../types';
import { adjacenciesForLevel } from './levelConstraints';
import { requiredAdjacency } from './blueprintMovementBlock';

const OPPOSITE: Record<MapDirection, MapDirection> = {
    n: 's',
    s: 'n',
    e: 'w',
    w: 'e'
};

export interface BlueprintNeighbor {
    roomId: string;
    direction?: MapDirection;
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
