import type { MapUpdate } from '../../bookkeeping/schema';
import type { MapDirection } from '../../map/directions/mapDirections';
import type { MovementBlockReason } from '../blueprintMovement';

export const DIR_LABEL: Record<MapDirection, string> = {
    n: 'north',
    s: 'south',
    e: 'east',
    w: 'west'
};

export interface PlayerMovementResolutionNone {
    status: 'none';
}

export interface PlayerMovementResolutionRejected {
    status: 'rejected';
    reason: MovementBlockReason | 'no_path' | 'ambiguous';
    direction?: MapDirection;
    message: string;
}

export interface PlayerMovementResolutionAccepted {
    status: 'accepted';
    mapUpdate: MapUpdate;
    fromRoomId: string;
    toRoomId: string;
    direction?: MapDirection;
    movingSlots: number[];
}

export type PlayerMovementResolution =
    | PlayerMovementResolutionNone
    | PlayerMovementResolutionRejected
    | PlayerMovementResolutionAccepted;

export function movementBlockMessage(
    reason: MovementBlockReason | 'no_path' | 'ambiguous',
    direction?: MapDirection,
    hint?: string
): string {
    if (hint?.trim()) return hint;
    const dir = direction ? DIR_LABEL[direction] : 'that way';
    switch (reason) {
        case 'level_edge':
            return `You cannot go ${dir} — solid wall only; there is no passage or door that way (map shows no passage).`;
        case 'closed_door':
            return `The way ${dir} is blocked by a closed door.`;
        case 'secret_passage':
            return `The way ${dir} is hidden — you have not found a passage there yet.`;
        case 'impassable':
            return `You cannot go ${dir} — the path is impassable.`;
        case 'no_path':
            return 'There is no passable route to that destination from here.';
        case 'ambiguous':
            return 'That movement is unclear — name a compass direction or a destination you can reach.';
        default:
            return `You cannot go ${dir}.`;
    }
}

export function formatMovementResolutionForPrompt(
    resolution: PlayerMovementResolution,
    opts?: { clientIntentIgnored?: boolean; partyRoomId?: string; partyRoomLabel?: string }
): string {
    const stayPut =
        opts?.partyRoomLabel?.trim() || opts?.partyRoomId?.trim()
            ? ` Party remains in ${opts.partyRoomLabel?.trim() || opts.partyRoomId}.`
            : '';
    if (resolution.status === 'none') {
        if (opts?.clientIntentIgnored) {
            return `VALIDATED MOVE: blocked — client map movement was not applied; party did not move.${stayPut} Narrate that they remain where they are.`;
        }
        return 'VALIDATED MOVE: (none this beat — do not move the party on the map unless a future beat includes explicit player travel.)';
    }
    if (resolution.status === 'rejected') {
        const noDoor =
            resolution.reason === 'level_edge'
                ? ' There is no door or opening on that bearing — describe only a solid wall or dead-end, never a chamber beyond.'
                : '';
        return `BLOCKED MOVE: ${resolution.message}${stayPut}${noDoor} Narrate that the party cannot enter that way this beat. Do NOT describe them inside a destination room. The map position does not change.`;
    }
    const dir = resolution.direction ? DIR_LABEL[resolution.direction] : 'via route';
    const transition = resolution.mapUpdate.levelTransition
        ? ` (level transition to ${resolution.mapUpdate.levelTransition.toRoomId})`
        : '';
    return `VALIDATED MOVE: ${dir} from ${resolution.fromRoomId} → ${resolution.toRoomId}${transition}. Narrate this specific transition using the correct compass bearing. The map will update automatically — do not contradict this movement.`;
}
