import type { MapUpdate } from '../../bookkeeping/bookkeeping';
import type { GameRecord } from '../../types';
import type { MovementIntent } from '../../turn/playerBeatPlan';
import {
    inferConnectDirectionFromCoords,
    inferTravelDirection,
    PASS_THROUGH_MOVEMENT_PATTERN,
    parseTravelDirectionSequence,
    type MapDirection
} from '../../map/mapDirections';
import {
    listBlueprintExits,
    pathMovementBlockReason,
    resolveConnectedRoomInDirection
} from '../blueprintMovement';
import { levelDefinitionFor, requireLevelConstraints, roomLevelId, roomsOnShortestPath } from '../levelConstraints';
import {
    findBlueprintLevelTransition,
    getActiveLevelState,
    hasBlueprintAscendIntent,
    hasBlueprintDescendIntent,
    hasBlueprintTownIntent
} from '../levelState';
import { routeHintBetweenRooms } from '../blueprintRouteHint';
import {
    acceptFirstStepTowardRoom,
    buildAcceptedUpdate,
    enrichRejectedMove,
    extractNamedDestination,
    normalizeLabel,
    resolveDestinationRoomId,
    roomIdFromLabel
} from './movementResolutionHelpers';
import {
    movementBlockMessage,
    type PlayerMovementResolution,
    type PlayerMovementResolutionRejected
} from './movementResolutionTypes';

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

function resolveBlueprintLevelTransitionMove(
    game: GameRecord,
    levelId: string,
    fromRoomId: string,
    playerText: string,
    movingSlots: number[]
): PlayerMovementResolution {
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const crossLevel = findBlueprintLevelTransition(constraints, levelId, fromRoomId, playerText);
    if (!crossLevel) {
        return {
            status: 'rejected',
            reason: 'level_edge',
            message: movementBlockMessage('level_edge')
        };
    }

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
            mapUpdate: buildAcceptedUpdate(fromRoomId, downTransition.fromRoomId, movingSlots),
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

function resolveBlueprintCompassMove(
    game: GameRecord,
    levelId: string,
    fromRoomId: string,
    playerText: string,
    movingSlots: number[],
    directions: MapDirection[],
    destinationRoomId: string | undefined
): PlayerMovementResolution {
    const stepped = resolveBlueprintCompassSteps(game, levelId, fromRoomId, directions);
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
        direction: directions[directions.length - 1],
        movingSlots
    };
}

export function resolveBlueprintMovement(
    game: GameRecord,
    playerText: string,
    movingSlots: number[],
    fromRoomId: string
): PlayerMovementResolution {
    const levels = game.dnd.campaignLevels;
    if (!levels) return { status: 'none' };
    const levelId = levels.activeLevelId;
    const compassDir = inferTravelDirection('', playerText);
    const directionSequence = parseTravelDirectionSequence(playerText);
    const namedDestination = extractNamedDestination(playerText);

    const hasLevelIntent =
        hasBlueprintAscendIntent(playerText) ||
        hasBlueprintDescendIntent(playerText) ||
        hasBlueprintTownIntent(playerText);

    if (namedDestination && /\b(?:back\s+to|return\s+to|back\s+to\s+the)\b/i.test(playerText)) {
        return acceptNamedDestinationMove(game, levelId, fromRoomId, namedDestination, movingSlots);
    }

    const destinationRoomId = resolveDestinationRoomId(
        game,
        levelId,
        playerText,
        namedDestination
    );

    if (directionSequence.length > 0) {
        return resolveBlueprintCompassMove(
            game,
            levelId,
            fromRoomId,
            playerText,
            movingSlots,
            directionSequence,
            destinationRoomId
        );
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
        return acceptNamedDestinationMove(game, levelId, fromRoomId, namedDestination, movingSlots);
    }

    if (hasLevelIntent && !compassDir) {
        return resolveBlueprintLevelTransitionMove(
            game,
            levelId,
            fromRoomId,
            playerText,
            movingSlots
        );
    }

    if (compassDir) {
        return resolveBlueprintCompassMove(
            game,
            levelId,
            fromRoomId,
            playerText,
            movingSlots,
            [compassDir],
            destinationRoomId
        );
    }

    if (namedDestination) {
        return acceptNamedDestinationMove(game, levelId, fromRoomId, namedDestination, movingSlots);
    }

    return { status: 'none' };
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
