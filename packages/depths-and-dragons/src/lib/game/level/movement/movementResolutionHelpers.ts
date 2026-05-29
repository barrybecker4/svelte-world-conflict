import type { MapUpdate } from '../../bookkeeping/bookkeeping';
import type { ChatMessage, GameRecord } from '../../types';
import { hasMovementLanguage, PASS_THROUGH_MOVEMENT_PATTERN } from '../../map/mapDirections';
import { hintForBlockedDirectionFromRoom } from '../../map/explorationMapFormat';
import {
    findDestinationRoomInText,
    firstStepTowardDestination,
    hintForMovementWithDestination
} from '../blueprintRouteHint';
import { requireLevelConstraints, roomLevelId } from '../levelConstraints';
import {
    movementBlockMessage,
    type PlayerMovementResolutionAccepted,
    type PlayerMovementResolutionRejected
} from './movementResolutionTypes';

export function buildAcceptedUpdate(
    fromRoomId: string,
    toRoomId: string,
    movingSlots: number[],
    levelTransition?: MapUpdate['levelTransition']
): MapUpdate {
    const reveal: NonNullable<MapUpdate['reveal']> = [{ roomId: toRoomId }];
    if (fromRoomId !== toRoomId) {
        reveal.push({ roomId: fromRoomId });
    }
    const move: NonNullable<MapUpdate['move']> = movingSlots.map((slot) => ({
        slot: String(slot),
        locationId: toRoomId
    }));
    return {
        reveal,
        move: fromRoomId !== toRoomId ? move : undefined,
        ...(levelTransition ? { levelTransition } : {})
    };
}

export function playerMovementText(messages: ChatMessage[]): string {
    return messages
        .filter(
            (m) =>
                m.authorSlot !== 'DM' &&
                (m.kind === 'action' || (m.kind === 'speech' && hasMovementLanguage(m.text)))
        )
        .map((m) => m.text)
        .join('\n');
}

export function normalizeLabel(text: string): string {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

export function roomIdFromLabel(
    constraints: ReturnType<typeof requireLevelConstraints>,
    levelId: string,
    label: string
): string | undefined {
    const norm = normalizeLabel(label);
    if (!norm) return undefined;
    const rooms = constraints.requiredRooms.filter((r) => r.levelId === levelId);
    for (const room of rooms) {
        const roomNorm = normalizeLabel(room.label);
        const idNorm = normalizeLabel(room.roomId.replace(/-/g, ' '));
        if (norm === roomNorm || norm === idNorm) return room.roomId;
        if (roomNorm.includes(norm) || norm.includes(roomNorm)) return room.roomId;
        if (idNorm.includes(norm) || norm.includes(idNorm)) return room.roomId;
    }
    return undefined;
}

export function extractNamedDestination(text: string): string | undefined {
    if (PASS_THROUGH_MOVEMENT_PATTERN.test(text)) return undefined;
    const patterns = [
        /\b(?:return(?:s|ed|ing)?|go(?:es|ne|ing)?\s+back|head(?:s|ed|ing)?\s+back|walk(?:s|ed|ing)?\s+back|back\s+to)\s+(?:to\s+)?(?:the\s+)?(?:start(?:ing\s+(?:point|spot|area))?|ravine\s+stairs?)\b/i,
        /\b(?:return(?:s|ed|ing)?|go(?:es|ne|ing)?\s+back)\s+(?:to\s+)?(?:where\s+(?:you|we)\s+started|the\s+stairs?\s+where\s+(?:you|we)\s+began)\b/i,
        /\b(?:go|head|walk|move)(?:\s+(?:north|south|east|west))?\s+toward\s+(?:the\s+)?([A-Za-z][A-Za-z0-9\s''-]{2,50}?)(?=[.,!?;:\n]|$)/i,
        /\b(?:return(?:s|ed|ing)?|go(?:es|ne|ing)?|head(?:s|ed|ing)?|walk(?:s|ed|ing)?|back\s+to)\s+(?:to\s+)?(?:the\s+)?([A-Za-z][A-Za-z0-9\s''-]{2,50}?)(?=[.,!?;:\n]|$)/i
    ];
    for (const re of patterns) {
        const m = re.exec(text);
        if (!m) continue;
        if (re.source.includes('ravine')) {
            return 'ravine-stairs';
        }
        if (m[1]) {
            const label = m[1].trim();
            if (label.length >= 3 && !/^(the|a|an)$/i.test(label)) return label;
        }
    }
    return undefined;
}

export function enrichRejectedMove(
    game: GameRecord,
    fromRoomId: string,
    playerText: string,
    rejected: PlayerMovementResolutionRejected
): PlayerMovementResolutionRejected {
    if (rejected.reason !== 'level_edge' && rejected.reason !== 'no_path') {
        return rejected;
    }
    const hint =
        hintForMovementWithDestination(game, fromRoomId, playerText, rejected.direction) ??
        (rejected.direction
            ? hintForBlockedDirectionFromRoom(game, fromRoomId, rejected.direction)
            : undefined);
    return {
        ...rejected,
        message: movementBlockMessage(rejected.reason, rejected.direction, hint)
    };
}

export function resolveDestinationRoomId(
    game: GameRecord,
    levelId: string,
    playerText: string,
    namedLabel?: string
): string | undefined {
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    if (namedLabel) {
        const fromLabel = roomIdFromLabel(constraints, levelId, namedLabel);
        if (fromLabel) return fromLabel;
    }
    return findDestinationRoomInText(constraints, playerText);
}

export function acceptFirstStepTowardRoom(
    game: GameRecord,
    levelId: string,
    fromRoomId: string,
    targetRoomId: string,
    movingSlots: number[]
): PlayerMovementResolutionAccepted | undefined {
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const step = firstStepTowardDestination(game, fromRoomId, targetRoomId);
    if (!step) return undefined;

    const targetLevel = roomLevelId(constraints, targetRoomId);
    const stepLevel = roomLevelId(constraints, step.toRoomId);
    let levelTransition: MapUpdate['levelTransition'];
    if (stepLevel && targetLevel && stepLevel !== levelId) {
        const transition = constraints.levelTransitions.find(
            (t) =>
                t.fromLevelId === levelId &&
                t.fromRoomId === fromRoomId &&
                t.toLevelId === stepLevel &&
                t.toRoomId === step.toRoomId
        );
        if (transition) {
            levelTransition = {
                fromRoomId,
                toLevelId: stepLevel,
                toRoomId: step.toRoomId
            };
        }
    }

    return {
        status: 'accepted',
        mapUpdate: buildAcceptedUpdate(fromRoomId, step.toRoomId, movingSlots, levelTransition),
        fromRoomId,
        toRoomId: step.toRoomId,
        movingSlots
    };
}
