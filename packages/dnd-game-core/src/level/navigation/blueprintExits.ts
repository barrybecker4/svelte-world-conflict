import { inferConnectDirectionFromCoords, type MapDirection } from '../../map/directions/mapDirections';
import { inferDirectionBetweenRegions } from '../../map/grid/gridPlacement';
import type { BlueprintRoom, CampaignLevelState, ScenarioLevelConstraints } from '../types';
import type { ExplorationMap } from '../../map/types';
import type { GameRecord } from '../../types';
import { blueprintGraphNeighbors } from './blueprintMovementGraph';
import { pathMovementBlockReason, type MovementBlockReason } from './blueprintMovementBlock';

const DIR_ORDER: MapDirection[] = ['n', 's', 'e', 'w'];

export interface BlueprintExit {
    roomId: string;
    direction?: MapDirection;
    blocked: boolean;
    blockReason?: MovementBlockReason;
}

function abstractLayoutPoint(
    map: ExplorationMap | undefined,
    rooms: BlueprintRoom[],
    roomId: string
): { x: number; y: number } | undefined {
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
    // Nav buttons must match the painted tile map. Never mix tile-region centers (grid
    // pixel space) with blueprint location coords (abstract graph space).
    const fromRegion = map?.regions?.[fromRoomId];
    const toRegion = map?.regions?.[toRoomId];
    if (fromRegion && toRegion) {
        return inferDirectionBetweenRegions(fromRegion, toRegion);
    }

    const fromAbstract = abstractLayoutPoint(map, rooms, fromRoomId);
    const toAbstract = abstractLayoutPoint(map, rooms, toRoomId);
    if (fromAbstract && toAbstract) {
        return inferConnectDirectionFromCoords(fromAbstract, toAbstract);
    }

    return tagged;
}

/** Keep every distinct destination; rooms sharing a compass bearing stay visible. */
function dedupeNavigationExits(exits: BlueprintExit[]): BlueprintExit[] {
    const seen = new Set<string>();
    const out: BlueprintExit[] = [];
    for (const exit of exits) {
        if (!exit.direction) continue;
        const key = `${exit.direction}:${exit.roomId}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(exit);
    }
    out.sort((a, b) => {
        if (a.blocked !== b.blocked) return a.blocked ? 1 : -1;
        const ai = a.direction ? DIR_ORDER.indexOf(a.direction) : 4;
        const bi = b.direction ? DIR_ORDER.indexOf(b.direction) : 4;
        if (ai !== bi) return ai - bi;
        return a.roomId.localeCompare(b.roomId);
    });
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

/** Map nav / ROOM EXITS: tile layout compass (fallback: constraint tags); all distinct destinations stay listed. */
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

    return dedupeNavigationExits(exits);
}
