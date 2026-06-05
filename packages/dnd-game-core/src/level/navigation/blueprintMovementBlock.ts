import { connectionKey, type MapDirection } from '../../map/mapDirections';
import type { BlueprintConnection, CampaignLevelState, LevelBlueprint, ScenarioLevelConstraints } from '../types';
import type { ExplorationMap } from '../../map/types';
import type { GameRecord } from '../../types';
import { adjacenciesForLevel, roomsOnShortestPath } from '../constraints/levelConstraints';

/** Why a directional move into a pre-generated room was rejected. */
export type MovementBlockReason = 'closed_door' | 'secret_passage' | 'impassable' | 'level_edge';

export function findBlueprintConnection(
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

export function requiredAdjacency(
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

function connectionIsClosed(
    map: ExplorationMap | undefined,
    blueprint: LevelBlueprint,
    fromRoomId: string,
    toRoomId: string
): boolean {
    const mapOpen = mapConnectionOpen(map, fromRoomId, toRoomId);
    if (mapOpen === true) return false;
    if (mapOpen === false) return true;
    const bpOpen = findBlueprintConnection(blueprint, fromRoomId, toRoomId)?.doorOpen;
    return bpOpen === false;
}

function connectionHasDoorGate(
    map: ExplorationMap | undefined,
    fromRoomId: string,
    toRoomId: string
): boolean {
    if (!map?.doorTiles) return false;
    return connectionKey(fromRoomId, toRoomId) in map.doorTiles;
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
        if (
            connectionHasDoorGate(map, fromRoomId, toRoomId) &&
            connectionIsClosed(map, blueprint, fromRoomId, toRoomId) &&
            !options?.allowTraversal
        ) {
            return 'closed_door';
        }
        return undefined;
    }

    if (secretPassageBlocks(blueprint, levelState.revealState, fromRoomId, toRoomId)) {
        return 'secret_passage';
    }

    if (connectionIsClosed(map, blueprint, fromRoomId, toRoomId) && !options?.allowTraversal) {
        return 'closed_door';
    }

    return undefined;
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
