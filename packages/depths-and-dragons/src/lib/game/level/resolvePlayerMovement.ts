import type { MapUpdate } from '../bookkeeping/bookkeeping';
import type { ChatMessage, CharacterSheet, GameRecord } from '../types';
import {
    isMovementNone,
    type MovementIntent,
    type PlayerBeatPlanMovement
} from '../turn/playerBeatPlan';
import {
    hasMovementLanguage,
    inferConnectDirectionFromCoords,
    inferTravelDirection,
    PASS_THROUGH_MOVEMENT_PATTERN,
    parseTravelDirectionSequence,
    type MapDirection
} from '../map/mapDirections';
import { inferMovingWitnessSlots } from '../map/mapWitnesses';
import {
    hintForBlockedDirectionFromRoom,
    matchLevelTransitionFromPlayerText
} from '../map/explorationMapFormat';
import {
    findDestinationRoomInText,
    firstStepTowardDestination,
    hintForMovementWithDestination,
    routeHintBetweenRooms
} from './blueprintRouteHint';
import {
    listBlueprintExits,
    pathMovementBlockReason,
    resolveConnectedRoomInDirection,
    type MovementBlockReason
} from './blueprintMovement';
import {
    levelDefinitionFor,
    requireLevelConstraints,
    roomLevelId,
    roomsOnShortestPath
} from './levelConstraints';
import {
    findBlueprintLevelTransition,
    getActiveLevelState,
    hasBlueprintAscendIntent,
    hasBlueprintDescendIntent,
    hasBlueprintTownIntent,
    hasBlueprintTravelIntent,
    isBlueprintMode
} from './levelState';

const DIR_LABEL: Record<MapDirection, string> = {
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

export interface ResolvePlayerMovementInput {
    game: GameRecord;
    playerMessages: ChatMessage[];
    witnessingSlots: number[];
    sheets: Record<string, CharacterSheet>;
}

function playerMovementText(messages: ChatMessage[]): string {
    return messages
        .filter(
            (m) =>
                m.authorSlot !== 'DM' &&
                (m.kind === 'action' || (m.kind === 'speech' && hasMovementLanguage(m.text)))
        )
        .map((m) => m.text)
        .join('\n');
}

function normalizeLabel(text: string): string {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function roomIdFromLabel(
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

function extractNamedDestination(text: string): string | undefined {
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

function enrichRejectedMove(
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

function resolveDestinationRoomId(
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

function acceptFirstStepTowardRoom(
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

export function movementBlockMessage(
    reason: MovementBlockReason | 'no_path' | 'ambiguous',
    direction?: MapDirection,
    hint?: string
): string {
    if (hint?.trim()) return hint;
    const dir = direction ? DIR_LABEL[direction] : 'that way';
    switch (reason) {
        case 'level_edge':
            return `You cannot go ${dir} — there is no passage or door that way.`;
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

function buildAcceptedUpdate(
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

function extractPassThroughKeywords(text: string): string[] {
    const keywords: string[] = [];
    const throughMatch = text.match(
        /\bthrough\s+(?:the\s+)?([a-z][a-z0-9\s''-]{1,40}?)(?=\s+into\b|[.,!?;:\n]|$)/i
    );
    if (throughMatch?.[1]) keywords.push(normalizeLabel(throughMatch[1]));
    const intoMatch = text.match(/\binto\s+(?:the\s+)?([a-z][a-z0-9\s''-]{1,40}?)(?=[.,!?;:\n]|$)/i);
    if (intoMatch?.[1]) keywords.push(normalizeLabel(intoMatch[1]));
    return keywords.filter((k) => k.length >= 2);
}

function keywordScoreForRoom(label: string, roomId: string, keywords: string[]): number {
    const hay = `${normalizeLabel(label)} ${normalizeLabel(roomId.replace(/-/g, ' '))}`;
    let score = 0;
    for (const keyword of keywords) {
        if (keyword.length < 3) continue;
        if (hay.includes(keyword) || keyword.includes(hay)) score += 3;
        else if (hay.split(' ').some((w) => w.startsWith(keyword) || keyword.startsWith(w))) score += 1;
    }
    return score;
}

function resolveBlueprintPassThrough(
    game: GameRecord,
    levelId: string,
    fromRoomId: string,
    playerText: string
): { roomId: string; direction?: MapDirection } | undefined {
    if (!PASS_THROUGH_MOVEMENT_PATTERN.test(playerText)) return undefined;

    const levelState = getActiveLevelState(game);
    if (!levelState) return undefined;
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const exits = listBlueprintExits(game, levelState, constraints, levelId, fromRoomId).filter(
        (e) => !e.blocked
    );
    if (exits.length === 0) return undefined;

    const keywords = extractPassThroughKeywords(playerText);
    const fromRoom = constraints.requiredRooms.find(
        (r) => r.roomId === fromRoomId && r.levelId === levelId
    );
    if (fromRoom && keywords.length > 0) {
        const fromNorm = normalizeLabel(fromRoom.label);
        const fromIdNorm = normalizeLabel(fromRoomId.replace(/-/g, ' '));
        const throughKeyword = keywords.find(
            (k) =>
                k.length >= 3 &&
                (fromNorm.includes(k) ||
                    fromIdNorm.includes(k) ||
                    k.includes(fromNorm.split(' ')[0] ?? ''))
        );
        if (throughKeyword) {
            const intoKeywords = keywords.filter((k) => k !== throughKeyword);
            if (intoKeywords.length > 0) {
                let best: { roomId: string; direction?: MapDirection; score: number } | undefined;
                for (const exit of exits) {
                    const dest = constraints.requiredRooms.find((r) => r.roomId === exit.roomId);
                    const label = dest?.label ?? exit.roomId;
                    const score = keywordScoreForRoom(label, exit.roomId, intoKeywords);
                    if (!best || score > best.score) {
                        best = { roomId: exit.roomId, direction: exit.direction, score };
                    }
                }
                if (best && best.score > 0) {
                    return { roomId: best.roomId, direction: best.direction };
                }
            }
            const dirOrder: MapDirection[] = ['s', 'e', 'w', 'n'];
            for (const dir of dirOrder) {
                const match = exits.find((e) => e.direction === dir);
                if (match) {
                    return { roomId: match.roomId, direction: match.direction };
                }
            }
        }
    }

    if (keywords.length > 0) {
        let best: { roomId: string; direction?: MapDirection; score: number } | undefined;
        for (const exit of exits) {
            const room = constraints.requiredRooms.find((r) => r.roomId === exit.roomId);
            const label = room?.label ?? exit.roomId;
            const score = keywordScoreForRoom(label, exit.roomId, keywords);
            if (!best || score > best.score) {
                best = { roomId: exit.roomId, direction: exit.direction, score };
            }
        }
        if (best && best.score > 0) {
            return { roomId: best.roomId, direction: best.direction };
        }
    }

    if (exits.length === 1) {
        return { roomId: exits[0]!.roomId, direction: exits[0]!.direction };
    }

    return undefined;
}

function resolveBlueprintCompassSteps(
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

function resolveBlueprintNamedDestination(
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
        if (/start|ravine\s+stairs?/i.test(destinationLabel)) {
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

function resolveFreeformCompassStep(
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

function resolveBlueprintMovement(
    game: GameRecord,
    playerText: string,
    movingSlots: number[],
    fromRoomId: string
): PlayerMovementResolution {
    const levels = game.dnd.campaignLevels;
    if (!levels) return { status: 'none' };
    const levelId = levels.activeLevelId;
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const compassDir = inferTravelDirection('', playerText);
    const directionSequence = parseTravelDirectionSequence(playerText);
    const namedDestination = extractNamedDestination(playerText);

    const hasLevelIntent =
        hasBlueprintAscendIntent(playerText) ||
        hasBlueprintDescendIntent(playerText) ||
        hasBlueprintTownIntent(playerText);

    if (namedDestination && /\b(?:back\s+to|return\s+to|back\s+to\s+the)\b/i.test(playerText)) {
        const resolved = resolveBlueprintNamedDestination(
            game,
            levelId,
            fromRoomId,
            namedDestination
        );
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

    const destinationRoomId = resolveDestinationRoomId(
        game,
        levelId,
        playerText,
        namedDestination
    );

    if (directionSequence.length > 0) {
        const stepped = resolveBlueprintCompassSteps(game, levelId, fromRoomId, directionSequence);
        if ('status' in stepped) {
            if (destinationRoomId) {
                const first = acceptFirstStepTowardRoom(
                    game,
                    levelId,
                    fromRoomId,
                    destinationRoomId,
                    movingSlots
                );
                if (first) return first;
            }
            return enrichRejectedMove(game, fromRoomId, playerText, stepped);
        }
        return {
            status: 'accepted',
            mapUpdate: buildAcceptedUpdate(fromRoomId, stepped.roomId, movingSlots),
            fromRoomId,
            toRoomId: stepped.roomId,
            direction: directionSequence[directionSequence.length - 1],
            movingSlots
        };
    }

    const passThrough = resolveBlueprintPassThrough(game, levelId, fromRoomId, playerText);
    if (passThrough) {
        return {
            status: 'accepted',
            mapUpdate: buildAcceptedUpdate(fromRoomId, passThrough.roomId, movingSlots),
            fromRoomId,
            toRoomId: passThrough.roomId,
            direction: passThrough.direction,
            movingSlots
        };
    }

    if (namedDestination && !compassDir) {
        const resolved = resolveBlueprintNamedDestination(
            game,
            levelId,
            fromRoomId,
            namedDestination
        );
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

    if (hasLevelIntent && !compassDir) {
        const crossLevel = findBlueprintLevelTransition(
            constraints,
            levelId,
            fromRoomId,
            playerText
        );
        if (crossLevel) {
            const downTransition =
                crossLevel.toLevelId !== levelId
                    ? constraints.levelTransitions.find(
                          (t) =>
                              t.fromLevelId === levelId &&
                              t.direction === 'down' &&
                              t.toLevelId === crossLevel.toLevelId &&
                              t.toRoomId === crossLevel.toRoomId
                      )
                    : undefined;
            if (
                downTransition &&
                downTransition.fromRoomId !== fromRoomId &&
                crossLevel.toLevelId !== levelId
            ) {
                return {
                    status: 'accepted',
                    mapUpdate: buildAcceptedUpdate(
                        fromRoomId,
                        downTransition.fromRoomId,
                        movingSlots
                    ),
                    fromRoomId,
                    toRoomId: downTransition.fromRoomId,
                    movingSlots
                };
            }
            const levelTransition =
                crossLevel.toLevelId !== levelId
                    ? {
                          fromRoomId: crossLevel.fromRoomId ?? fromRoomId,
                          toLevelId: crossLevel.toLevelId,
                          toRoomId: crossLevel.toRoomId
                      }
                    : undefined;
            return {
                status: 'accepted',
                mapUpdate: buildAcceptedUpdate(
                    fromRoomId,
                    crossLevel.toRoomId,
                    movingSlots,
                    levelTransition
                ),
                fromRoomId,
                toRoomId: crossLevel.toRoomId,
                movingSlots
            };
        }
        return {
            status: 'rejected',
            reason: 'level_edge',
            message: movementBlockMessage('level_edge')
        };
    }

    if (compassDir) {
        const stepped = resolveBlueprintCompassSteps(game, levelId, fromRoomId, [compassDir]);
        if ('status' in stepped) {
            if (destinationRoomId) {
                const first = acceptFirstStepTowardRoom(
                    game,
                    levelId,
                    fromRoomId,
                    destinationRoomId,
                    movingSlots
                );
                if (first) return first;
            }
            return enrichRejectedMove(game, fromRoomId, playerText, stepped);
        }
        return {
            status: 'accepted',
            mapUpdate: buildAcceptedUpdate(fromRoomId, stepped.roomId, movingSlots),
            fromRoomId,
            toRoomId: stepped.roomId,
            direction: compassDir,
            movingSlots
        };
    }

    if (namedDestination) {
        const resolved = resolveBlueprintNamedDestination(
            game,
            levelId,
            fromRoomId,
            namedDestination
        );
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

    return { status: 'none' };
}

function resolveFreeformMovement(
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

export function resolvePlayerMovement(input: ResolvePlayerMovementInput): PlayerMovementResolution {
    const playerText = playerMovementText(input.playerMessages);
    if (!playerText.trim()) {
        return { status: 'none' };
    }

    const movingSlots = inferMovingWitnessSlots(
        playerText,
        input.witnessingSlots,
        input.sheets
    );
    if (movingSlots.length === 0) {
        return { status: 'none' };
    }

    const map = input.game.dnd.explorationMap;
    const anchorSlot = movingSlots[0]!;
    const fromRoomId = map?.positions[String(anchorSlot)];
    if (!fromRoomId) {
        return { status: 'none' };
    }

    if (isBlueprintMode(input.game)) {
        const transitionExit = matchLevelTransitionFromPlayerText(
            input.game,
            fromRoomId,
            playerText
        );
        if (transitionExit) {
            return {
                status: 'accepted',
                mapUpdate: buildAcceptedUpdate(
                    fromRoomId,
                    transitionExit.toRoomId,
                    movingSlots,
                    {
                        fromRoomId,
                        toLevelId: transitionExit.toLevelId,
                        toRoomId: transitionExit.toRoomId
                    }
                ),
                fromRoomId,
                toRoomId: transitionExit.toRoomId,
                movingSlots
            };
        }
        if (!hasMovementLanguage(playerText) && !hasBlueprintTravelIntent(playerText)) {
            return { status: 'none' };
        }
        return resolveBlueprintMovement(input.game, playerText, movingSlots, fromRoomId);
    }

    if (!hasMovementLanguage(playerText)) {
        return { status: 'none' };
    }
    return resolveFreeformMovement(input.game, playerText, movingSlots, fromRoomId);
}

function movingSlotsFromBeatPlan(
    movement: MovementIntent,
    witnessingSlots: number[]
): number[] {
    if (movement.slots?.length) {
        const want = new Set(movement.slots);
        const filtered = witnessingSlots.filter((s) => want.has(String(s)));
        if (filtered.length > 0) return filtered;
    }
    return witnessingSlots;
}

function resolveBlueprintMovementFromIntent(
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
        const resolved = resolveBlueprintNamedDestination(
            game,
            levelId,
            fromRoomId,
            movement.destinationRoomId
        );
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

    return { status: 'none' };
}

function resolveFreeformMovementFromIntent(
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

/** Resolve movement from structured PlayerBeatPlan (no natural-language parsing). */
export function resolveMovementFromBeatPlan(
    game: GameRecord,
    movement: PlayerBeatPlanMovement,
    witnessingSlots: number[],
    _sheets: Record<string, CharacterSheet>
): PlayerMovementResolution {
    if (isMovementNone(movement)) {
        return { status: 'none' };
    }

    const movingSlots = movingSlotsFromBeatPlan(movement, witnessingSlots);
    if (movingSlots.length === 0) {
        return { status: 'none' };
    }

    const map = game.dnd.explorationMap;
    const fromRoomId = map?.positions[String(movingSlots[0]!)];
    if (!fromRoomId) {
        return { status: 'none' };
    }

    if (isBlueprintMode(game)) {
        return resolveBlueprintMovementFromIntent(game, movement, movingSlots, fromRoomId);
    }

    return resolveFreeformMovementFromIntent(game, movement, movingSlots, fromRoomId);
}

export function formatMovementResolutionForPrompt(resolution: PlayerMovementResolution): string {
    if (resolution.status === 'none') {
        return 'VALIDATED MOVE: (none this beat — do not move the party on the map unless a future beat includes explicit player travel.)';
    }
    if (resolution.status === 'rejected') {
        return `BLOCKED MOVE: ${resolution.message} Narrate that the party cannot go that way. Do NOT move them on the map.`;
    }
    const dir = resolution.direction ? DIR_LABEL[resolution.direction] : 'via route';
    const transition = resolution.mapUpdate.levelTransition
        ? ` (level transition to ${resolution.mapUpdate.levelTransition.toRoomId})`
        : '';
    return `VALIDATED MOVE: ${dir} from ${resolution.fromRoomId} → ${resolution.toRoomId}${transition}. Narrate this specific transition using the correct compass bearing. The map will update automatically — do not contradict this movement.`;
}
