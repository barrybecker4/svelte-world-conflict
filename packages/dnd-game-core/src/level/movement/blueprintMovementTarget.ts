import type { MapUpdate } from '../../bookkeeping/schema';
import type { GameRecord } from '../../types';
import type { MapDirection } from '../../map/directions/mapDirections';
import { inferConnectDirectionFromCoords } from '../../map/directions/mapDirections';
import { pathMovementBlockReason } from '../blueprintMovement';
import {
    levelDefinitionFor,
    requireLevelConstraints,
    roomLevelId,
    roomsOnShortestPath
} from '../constraints/levelConstraints';
import { getActiveLevelState } from '../levelState';
import { routeHintBetweenRooms } from '../navigation/blueprintRouteHint';
import { normalizeLabel, roomIdFromLabel } from './movementResolutionHelpers';
import {
    movementBlockMessage,
    type PlayerMovementResolutionRejected
} from './movementResolutionTypes';

export function rejectMovement(
    reason: PlayerMovementResolutionRejected['reason'],
    direction?: MapDirection,
    route?: string
): PlayerMovementResolutionRejected {
    return {
        status: 'rejected',
        reason,
        direction,
        message: movementBlockMessage(reason, direction, route)
    };
}

export function resolveTargetRoomId(
    game: GameRecord,
    levelId: string,
    fromRoomId: string,
    destinationLabel: string
): { roomId: string; levelTransition?: MapUpdate['levelTransition'] } | undefined {
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const levelState = getActiveLevelState(game);
    if (!levelState) return undefined;

    const trimmed = destinationLabel.trim();
    let targetRoomId = levelState.blueprint.rooms.some((r) => r.id === trimmed)
        ? trimmed
        : roomIdFromLabel(constraints, levelId, destinationLabel);
    let levelTransition: MapUpdate['levelTransition'];

    if (!targetRoomId) {
        for (const room of constraints.requiredRooms) {
            const match = roomIdFromLabel(constraints, room.levelId, destinationLabel);
            if (match) {
                targetRoomId = match;
                const targetLevel = roomLevelId(constraints, match);
                if (targetLevel && targetLevel !== levelId) {
                    levelTransition = {
                        fromRoomId,
                        toLevelId: targetLevel,
                        toRoomId: match
                    };
                }
                break;
            }
        }
    }

    if (!targetRoomId) {
        const startingRoom = levelDefinitionFor(constraints, levelId).startingRoomId;
        const destNorm = normalizeLabel(destinationLabel);
        if (destNorm === normalizeLabel(startingRoom.replace(/-/g, ' '))) {
            targetRoomId = startingRoom;
        }
    }

    if (!targetRoomId) return undefined;
    return { roomId: targetRoomId, levelTransition };
}

export function validatePathUnblocked(
    game: GameRecord,
    levelId: string,
    path: string[]
): PlayerMovementResolutionRejected | undefined {
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const levelState = getActiveLevelState(game);
    if (!levelState) return rejectMovement('no_path');

    for (let i = 0; i < path.length - 1; i++) {
        const block = pathMovementBlockReason(
            game,
            levelState,
            constraints,
            levelId,
            path[i]!,
            path[i + 1]!,
            { allowTraversal: false }
        );
        if (block) {
            const fromLoc = path[i]!;
            const toLoc = path[i + 1]!;
            const from = levelState.blueprint.rooms.find((r) => r.id === fromLoc);
            const to = levelState.blueprint.rooms.find((r) => r.id === toLoc);
            const direction =
                from && to ? inferConnectDirectionFromCoords(from, to) : undefined;
            return rejectMovement(block, direction);
        }
    }
    return undefined;
}

export function validateCrossLevelTransition(
    game: GameRecord,
    levelId: string,
    fromRoomId: string,
    targetRoomId: string,
    levelTransition: MapUpdate['levelTransition'] | undefined
): PlayerMovementResolutionRejected | undefined {
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const levelState = getActiveLevelState(game);
    if (!levelState) return rejectMovement('no_path');

    const targetLevelId = roomLevelId(constraints, targetRoomId) ?? levelId;
    if (targetLevelId !== levelId && levelTransition) {
        const block = pathMovementBlockReason(
            game,
            levelState,
            constraints,
            levelId,
            fromRoomId,
            levelTransition.fromRoomId ?? fromRoomId,
            { allowTraversal: false }
        );
        if (block) return rejectMovement(block);
    }
    return undefined;
}

export function validateNamedDestinationPath(
    game: GameRecord,
    levelId: string,
    fromRoomId: string,
    targetRoomId: string
): PlayerMovementResolutionRejected | undefined {
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const path = roomsOnShortestPath(constraints, levelId, fromRoomId, targetRoomId);
    if (path.length < 2 || path[path.length - 1] !== targetRoomId) {
        const route = routeHintBetweenRooms(game, fromRoomId, targetRoomId);
        return rejectMovement('no_path', undefined, route);
    }
    return validatePathUnblocked(game, levelId, path);
}
