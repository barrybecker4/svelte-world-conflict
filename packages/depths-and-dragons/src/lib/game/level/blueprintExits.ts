import { regionCenter } from '../map/explorationMapGrid';
import { inferConnectDirectionFromCoords, type MapDirection } from '../map/mapDirections';
import type {
    BlueprintRoom,
    CampaignLevelState,
    ExplorationMap,
    GameRecord,
    ScenarioLevelConstraints
} from '../types';
import { blueprintGraphNeighbors } from './blueprintMovementGraph';
import { pathMovementBlockReason, type MovementBlockReason } from './blueprintMovementBlock';
import {
    DIR_VECTOR,
    layoutDisplacementAligned,
    roomInDirectionByLayout
} from './blueprintDirection';

export interface BlueprintExit {
    roomId: string;
    direction?: MapDirection;
    blocked: boolean;
    blockReason?: MovementBlockReason;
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
