import type { MovementIntent } from '../../turn/plan/playerBeatPlan';
import type { GameRecord } from '../../types';
import { inferConnectDirectionFromCoords, type MapDirection } from '../../map/directions/mapDirections';
import { hintForBlockedDirectionFromRoom } from '../../map/view/format/roomExits';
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
