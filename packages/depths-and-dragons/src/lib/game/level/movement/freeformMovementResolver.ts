import type { MovementIntent } from '../../turn/playerBeatPlan';
import type { GameRecord } from '../../types';
import {
    inferConnectDirectionFromCoords,
    inferTravelDirection,
    parseTravelDirectionSequence,
    type MapDirection
} from '../../map/mapDirections';
import { hintForBlockedDirectionFromRoom } from '../../map/explorationMapFormat';
import { buildAcceptedUpdate } from './movementResolutionHelpers';
import {
    movementBlockMessage,
    type PlayerMovementResolution,
    type PlayerMovementResolutionRejected
} from './movementResolutionTypes';

export function resolveFreeformCompassStep(
    game: GameRecord,
    fromRoomId: string,
    direction: MapDirection
): { roomId: string } | PlayerMovementResolutionRejected {
    const map = game.dnd.explorationMap;
    if (!map) {
        return {
            status: 'rejected',
            reason: 'level_edge',
            direction,
            message: movementBlockMessage('level_edge', direction)
        };
    }
    const fromLoc = map.locations[fromRoomId];
    if (!fromLoc) {
        return {
            status: 'rejected',
            reason: 'level_edge',
            direction,
            message: movementBlockMessage('level_edge', direction)
        };
    }

    let bestId: string | undefined;
    let bestScore = -Infinity;
    for (const conn of map.connections) {
        const other = conn.from === fromRoomId ? conn.to : conn.to === fromRoomId ? conn.from : undefined;
        if (!other) continue;
        const otherLoc = map.locations[other];
        if (!otherLoc) continue;
        const dir = inferConnectDirectionFromCoords(fromLoc, otherLoc);
        if (dir !== direction) continue;
        const dx = otherLoc.x - fromLoc.x;
        const dy = otherLoc.y - fromLoc.y;
        const score = Math.abs(dx) + Math.abs(dy);
        if (score <= bestScore) continue;
        if (conn.doorOpen === false) {
            return {
                status: 'rejected',
                reason: 'closed_door',
                direction,
                message: movementBlockMessage('closed_door', direction)
            };
        }
        bestScore = score;
        bestId = other;
    }

    if (!bestId) {
        return {
            status: 'rejected',
            reason: 'level_edge',
            direction,
            message: movementBlockMessage(
                'level_edge',
                direction,
                hintForBlockedDirectionFromRoom(game, fromRoomId, direction)
            )
        };
    }
    return { roomId: bestId };
}

export function resolveFreeformMovement(
    game: GameRecord,
    playerText: string,
    movingSlots: number[],
    fromRoomId: string
): PlayerMovementResolution {
    const directionSequence = parseTravelDirectionSequence(playerText);
    const compassDir = inferTravelDirection('', playerText);
    const directions = directionSequence.length > 0 ? directionSequence : compassDir ? [compassDir] : [];

    if (directions.length === 0) {
        return { status: 'none' };
    }

    let current = fromRoomId;
    for (const direction of directions) {
        const step = resolveFreeformCompassStep(game, current, direction);
        if ('status' in step) return step;
        current = step.roomId;
    }

    return {
        status: 'accepted',
        mapUpdate: buildAcceptedUpdate(fromRoomId, current, movingSlots),
        fromRoomId,
        toRoomId: current,
        direction: directions[directions.length - 1],
        movingSlots
    };
}

export function resolveFreeformMovementFromIntent(
    game: GameRecord,
    movement: MovementIntent,
    movingSlots: number[],
    fromRoomId: string
): PlayerMovementResolution {
    const steps = movement.steps ?? [];
    if (steps.length === 0) return { status: 'none' };

    let current = fromRoomId;
    for (const direction of steps) {
        const step = resolveFreeformCompassStep(game, current, direction);
        if ('status' in step) return step;
        current = step.roomId;
    }

    return {
        status: 'accepted',
        mapUpdate: buildAcceptedUpdate(fromRoomId, current, movingSlots),
        fromRoomId,
        toRoomId: current,
        direction: steps[steps.length - 1],
        movingSlots
    };
}
