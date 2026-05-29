import type { MapUpdate } from '../../bookkeeping/bookkeeping';
import type { GameRecord } from '../../types';
import type { MovementIntent } from '../../turn/playerBeatPlan';
import { inferConnectDirectionFromCoords, type MapDirection } from '../../map/mapDirections';
import { pathMovementBlockReason, resolveConnectedRoomInDirection } from '../blueprintMovement';
import { levelDefinitionFor, requireLevelConstraints, roomLevelId, roomsOnShortestPath } from '../levelConstraints';
import { getActiveLevelState } from '../levelState';
import { routeHintBetweenRooms } from '../blueprintRouteHint';
import { buildAcceptedUpdate, normalizeLabel, roomIdFromLabel } from './movementResolutionHelpers';
import {
    movementBlockMessage,
    type PlayerMovementResolution,
    type PlayerMovementResolutionRejected
} from './movementResolutionTypes';

export function resolveBlueprintCompassSteps(
    game: GameRecord,
    levelId: string,
    startRoomId: string,
    directions: MapDirection[]
): { roomId: string } | PlayerMovementResolutionRejected {
    const levelState = getActiveLevelState(game);
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    if (!levelState) {
        return {
            status: 'rejected',
            reason: 'level_edge',
            message: movementBlockMessage('level_edge', directions[0])
        };
    }

    let current = startRoomId;
    for (const direction of directions) {
        const step = resolveConnectedRoomInDirection(
            game,
            levelState,
            constraints,
            levelId,
            current,
            direction,
            { allowTraversal: false }
        );
        if (!step.roomId || step.blocked) {
            const reason = step.blocked ?? 'level_edge';
            return {
                status: 'rejected',
                reason,
                direction,
                message: movementBlockMessage(reason, direction)
            };
        }
        current = step.roomId;
    }
    return { roomId: current };
}

export function resolveBlueprintNamedDestination(
    game: GameRecord,
    levelId: string,
    fromRoomId: string,
    destinationLabel: string
): { roomId: string; levelTransition?: MapUpdate['levelTransition'] } | PlayerMovementResolutionRejected {
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const levelState = getActiveLevelState(game);
    if (!levelState) {
        return {
            status: 'rejected',
            reason: 'no_path',
            message: movementBlockMessage('no_path')
        };
    }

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

    if (!targetRoomId) {
        return {
            status: 'rejected',
            reason: 'no_path',
            message: movementBlockMessage('no_path')
        };
    }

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
        if (block) {
            return {
                status: 'rejected',
                reason: block,
                message: movementBlockMessage(block)
            };
        }
        return { roomId: targetRoomId, levelTransition };
    }

    if (targetRoomId === fromRoomId) {
        return { roomId: fromRoomId };
    }

    const path = roomsOnShortestPath(constraints, levelId, fromRoomId, targetRoomId);
    if (path.length < 2 || path[path.length - 1] !== targetRoomId) {
        const route = routeHintBetweenRooms(game, fromRoomId, targetRoomId);
        return {
            status: 'rejected',
            reason: 'no_path',
            message: movementBlockMessage('no_path', undefined, route)
        };
    }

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
            return {
                status: 'rejected',
                reason: block,
                direction,
                message: movementBlockMessage(block, direction)
            };
        }
    }

    return { roomId: targetRoomId };
}

function acceptNamedDestinationMove(
    game: GameRecord,
    levelId: string,
    fromRoomId: string,
    namedDestination: string,
    movingSlots: number[]
): PlayerMovementResolution {
    const resolved = resolveBlueprintNamedDestination(game, levelId, fromRoomId, namedDestination);
    if ('status' in resolved) return resolved;
    return {
        status: 'accepted',
        mapUpdate: buildAcceptedUpdate(
            fromRoomId,
            resolved.roomId,
            movingSlots,
            resolved.levelTransition
        ),
        fromRoomId,
        toRoomId: resolved.roomId,
        movingSlots
    };
}

/** Resolve blueprint movement from structured beat plan or client movementIntent only. */
export function resolveBlueprintMovementFromIntent(
    game: GameRecord,
    movement: MovementIntent,
    movingSlots: number[],
    fromRoomId: string
): PlayerMovementResolution {
    const levels = game.dnd.campaignLevels;
    if (!levels) return { status: 'none' };

    const levelId = levels.activeLevelId;

    if (movement.levelTransition?.toRoomId) {
        const lt = movement.levelTransition;
        return {
            status: 'accepted',
            mapUpdate: buildAcceptedUpdate(fromRoomId, lt.toRoomId!, movingSlots, {
                fromRoomId,
                toLevelId: lt.toLevelId,
                toRoomId: lt.toRoomId
            }),
            fromRoomId,
            toRoomId: lt.toRoomId!,
            movingSlots
        };
    }

    const steps = movement.steps ?? [];
    if (steps.length > 0) {
        const stepped = resolveBlueprintCompassSteps(game, levelId, fromRoomId, steps);
        if ('status' in stepped) return stepped;
        return {
            status: 'accepted',
            mapUpdate: buildAcceptedUpdate(fromRoomId, stepped.roomId, movingSlots),
            fromRoomId,
            toRoomId: stepped.roomId,
            direction: steps[steps.length - 1],
            movingSlots
        };
    }

    if (movement.destinationRoomId) {
        return acceptNamedDestinationMove(
            game,
            levelId,
            fromRoomId,
            movement.destinationRoomId,
            movingSlots
        );
    }

    return { status: 'none' };
}
