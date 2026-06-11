import type { MapUpdate } from '../../bookkeeping/schema';
import type { GameRecord } from '../../types';
import type { MovementIntent } from '../../turn/plan/playerBeatPlan';
import type { MapDirection } from '../../map/directions/mapDirections';
import { requireLevelConstraints, roomLevelId } from '../constraints/levelConstraints';
import { resolveConnectedRoomInDirection } from '../blueprintMovement';
import { getActiveLevelState } from '../levelState';
import { buildAcceptedUpdate } from './movementResolutionHelpers';
import type { PlayerMovementResolution, PlayerMovementResolutionRejected } from './movementResolutionTypes';
import {
    rejectMovement,
    resolveTargetRoomId,
    validateCrossLevelTransition,
    validateNamedDestinationPath
} from './blueprintMovementTarget';

function resolveBlueprintLevelTransition(
    game: GameRecord,
    levelId: string,
    fromRoomId: string,
    movement: MovementIntent,
    movingSlots: number[]
): PlayerMovementResolution {
    const lt = movement.levelTransition;
    const toRoomId = lt?.toRoomId?.trim();
    if (!toRoomId) return { status: 'none' };

    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const fromLevelId = roomLevelId(constraints, fromRoomId) ?? levelId;
    const match = constraints.levelTransitions.find(
        (t) =>
            t.fromLevelId === fromLevelId &&
            t.fromRoomId === fromRoomId &&
            t.toRoomId === toRoomId &&
            (!lt?.toLevelId?.trim() || t.toLevelId === lt.toLevelId.trim())
    );
    if (!match) {
        return rejectMovement('no_path');
    }

    return {
        status: 'accepted',
        mapUpdate: buildAcceptedUpdate(fromRoomId, match.toRoomId, movingSlots, {
            fromRoomId,
            toLevelId: match.toLevelId,
            toRoomId: match.toRoomId
        }),
        fromRoomId,
        toRoomId: match.toRoomId,
        movingSlots
    };
}

export function resolveBlueprintCompassSteps(
    game: GameRecord,
    levelId: string,
    startRoomId: string,
    directions: MapDirection[]
): { roomId: string } | PlayerMovementResolutionRejected {
    const levelState = getActiveLevelState(game);
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    if (!levelState) {
        return rejectMovement('level_edge', directions[0]);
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
            return rejectMovement(step.blocked ?? 'level_edge', direction);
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
    const resolved = resolveTargetRoomId(game, levelId, fromRoomId, destinationLabel);
    if (!resolved) {
        return rejectMovement('no_path');
    }

    const { roomId: targetRoomId, levelTransition } = resolved;
    const crossLevelBlock = validateCrossLevelTransition(
        game,
        levelId,
        fromRoomId,
        targetRoomId,
        levelTransition
    );
    if (crossLevelBlock) return crossLevelBlock;
    if (levelTransition) {
        return { roomId: targetRoomId, levelTransition };
    }

    if (targetRoomId === fromRoomId) {
        return { roomId: fromRoomId };
    }

    const pathBlock = validateNamedDestinationPath(game, levelId, fromRoomId, targetRoomId);
    if (pathBlock) return pathBlock;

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
        return resolveBlueprintLevelTransition(game, levelId, fromRoomId, movement, movingSlots);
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
