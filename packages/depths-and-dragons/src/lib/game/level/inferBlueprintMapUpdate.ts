import type { MapUpdate } from '../bookkeeping/bookkeeping';
import type { GameRecord, ScenarioLevelConstraints } from '../types';
import {
    hasMovementLanguage,
    inferTravelDirection,
    type MapDirection
} from '../map/mapDirections';
import { inferDoorStatesFromText, inferMovingWitnessSlots } from '../map/inferMapUpdate';
import { levelDefinitionFor, requireLevelConstraints, roomLevelId } from './levelConstraints';
import {
    blueprintNeighbors,
    pathMovementBlockReason,
    resolveConnectedRoomInDirection,
    roomInDirectionByLayout
} from './blueprintMovement';
import {
    findBlueprintLevelTransition,
    getActiveLevelState,
    hasBlueprintAscendIntent,
    hasBlueprintDescendIntent,
    hasBlueprintTownIntent,
    hasBlueprintTravelIntent,
    isBlueprintMode
} from './levelState';

function normalizeLabel(text: string): string {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function roomIdFromLabel(
    constraints: ScenarioLevelConstraints,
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

function isPassageLikeRoom(
    constraints: ScenarioLevelConstraints,
    levelId: string,
    roomId: string
): boolean {
    const room = constraints.requiredRooms.find(
        (r) => r.levelId === levelId && r.roomId === roomId
    );
    if (!room) return false;
    const hay = `${room.label} ${room.roomId}`.toLowerCase();
    return /corridor|passage|tunnel|hall/.test(hay);
}

function canEnterRoom(
    game: GameRecord,
    levelId: string,
    fromRoomId: string,
    toRoomId: string,
    allowTraversal = true
): boolean {
    const levelState = getActiveLevelState(game);
    if (!levelState) return false;
    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    if (fromRoomId === toRoomId) return true;
    return !pathMovementBlockReason(
        game,
        levelState,
        constraints,
        levelId,
        fromRoomId,
        toRoomId,
        { allowTraversal }
    );
}

/** Narrative hints when the player names a passage or landmark instead of a compass direction. */
function neighborFromSceneHints(
    constraints: ScenarioLevelConstraints,
    levelId: string,
    fromRoomId: string,
    combinedText: string,
    travelDir?: MapDirection,
    blueprintRooms?: import('../types').BlueprintRoom[]
): string | undefined {
    const neighbors = blueprintNeighbors(constraints, levelId, fromRoomId);
    const mentionsPassage = /\b(?:passage|corridor|tunnel)\b/i.test(combinedText);
    const passageNamedByBearing = /\bpassage\s+in\s+the\s+(?:north|south|east|west)\b/i.test(
        combinedText
    );
    if (mentionsPassage) {
        const passageNeighbors = neighbors.filter((n) =>
            isPassageLikeRoom(constraints, levelId, n.roomId)
        );
        if (passageNeighbors.length === 1) {
            const only = passageNeighbors[0]!;
            if (!travelDir || passageNamedByBearing) {
                return only.roomId;
            }
            if (only.direction === travelDir) {
                return only.roomId;
            }
            if (
                blueprintRooms?.length &&
                roomInDirectionByLayout(blueprintRooms, fromRoomId, travelDir, [only.roomId]) ===
                    only.roomId
            ) {
                return only.roomId;
            }
        } else if (passageNeighbors.length > 1 && travelDir) {
            const dirMatch = passageNeighbors.find((n) => n.direction === travelDir);
            if (dirMatch) return dirMatch.roomId;
            if (blueprintRooms?.length) {
                const byLayout = roomInDirectionByLayout(
                    blueprintRooms,
                    fromRoomId,
                    travelDir,
                    passageNeighbors.map((n) => n.roomId)
                );
                if (byLayout) return byLayout;
            }
        }
    }

    if (/\b(?:woods?|grove|forest|underbrush|twisted\s+trees?|dense\s+foliage)\b/i.test(combinedText)) {
        for (const n of neighbors) {
            const room = constraints.requiredRooms.find(
                (r) => r.levelId === levelId && r.roomId === n.roomId
            );
            if (room && /grove|woods/i.test(room.label)) return n.roomId;
        }
    }

    if (/\b(?:tree|gnarled|massive\s+tree)\b/i.test(combinedText)) {
        const landmarks = constraints.requiredLandmarks ?? [];
        for (const n of neighbors) {
            if (landmarks.some((lm) => lm.levelId === levelId && lm.roomId === n.roomId && lm.kind === 'tree')) {
                return n.roomId;
            }
        }
    }

    if (travelDir && blueprintRooms?.length && neighbors.length > 0) {
        const directIds = neighbors.map((n) => n.roomId);
        return roomInDirectionByLayout(blueprintRooms, fromRoomId, travelDir, directIds);
    }

    return undefined;
}

function extractDestinationLabel(combinedText: string): string | undefined {
    const patterns = [
        /\b(?:enter(?:s|ed|ing)?|reach(?:es|ed|ing)?|arrive(?:s|d)? at|step(?:s|ped)? into|head(?:s|ed)? (?:into|to|down)|descend(?:s|ed)? (?:into|to)|walk(?:s|ed)? (?:into|to)|come to|venture(?:s|d)? into|proceed(?:s|ed)? (?:into|to)|make your way (?:into|to)|return(?:s|ed|ing)? to)\s+(?:the\s+)?([A-Za-z][A-Za-z0-9\s''-]{2,50}?)(?=[.,!?;:\n]|$)/i,
        /\b(?:the\s+)?([A-Z][a-z]+(?:\s+[A-Z][a-z]+){0,3})\s+(?:room|hall|corridor|passage|chamber|grove|court|stairs|landing|chamber)\b/
    ];
    for (const re of patterns) {
        const m = re.exec(combinedText);
        if (m?.[1]) {
            const label = m[1].trim();
            if (label.length >= 3) return label;
        }
    }
    return undefined;
}

function resolveReturnToStartingRoom(
    constraints: ScenarioLevelConstraints,
    levelId: string,
    combinedText: string,
    playerTurns?: string
): string | undefined {
    const text = [playerTurns, combinedText].filter(Boolean).join('\n').toLowerCase();
    if (
        !/\b(?:return(?:s|ed|ing)?|go(?:es|ne|ing)?\s+back|head(?:s|ed|ing)?\s+back|walk(?:s|ed|ing)?\s+back|back\s+to)\s+(?:to\s+)?(?:the\s+)?(?:start(?:ing\s+(?:point|spot|area))?|ravine\s+stairs?)\b/i.test(
            text
        ) &&
        !/\b(?:return(?:s|ed|ing)?|go(?:es|ne|ing)?\s+back)\s+(?:to\s+)?(?:where\s+(?:you|we)\s+started|the\s+stairs?\s+where\s+(?:you|we)\s+began)\b/i.test(
            text
        )
    ) {
        return undefined;
    }
    return levelDefinitionFor(constraints, levelId).startingRoomId;
}

function resolveTargetRoom(
    game: GameRecord,
    constraints: ScenarioLevelConstraints,
    levelId: string,
    currentRoomId: string,
    combinedText: string,
    travelDir?: MapDirection,
    playerTurns?: string
): { roomId?: string; levelTransition?: MapUpdate['levelTransition']; blocked?: boolean } {
    const playerText = playerTurns?.trim() ?? '';
    const playerDir = playerText ? inferTravelDirection(playerText) : undefined;
    const effectiveDir = playerDir ?? travelDir;
    const levelState = getActiveLevelState(game);
    const playerAscend = playerText ? hasBlueprintAscendIntent(playerText) : false;
    const playerDescend = playerText ? hasBlueprintDescendIntent(playerText) : false;
    const playerTown = playerText ? hasBlueprintTownIntent(playerText) : false;
    const combinedDescend = hasBlueprintDescendIntent(combinedText);
    const combinedAscend = hasBlueprintAscendIntent(combinedText);
    const combinedTown = hasBlueprintTownIntent(combinedText);
    let directionalBlocked: ReturnType<typeof resolveConnectedRoomInDirection> | undefined;

    const returnToStart = resolveReturnToStartingRoom(
        constraints,
        levelId,
        combinedText,
        playerTurns
    );
    if (
        returnToStart &&
        returnToStart !== currentRoomId &&
        canEnterRoom(game, levelId, currentRoomId, returnToStart) &&
        !playerAscend &&
        !playerDescend &&
        !playerTown
    ) {
        return { roomId: returnToStart };
    }

    if (
        effectiveDir &&
        levelState &&
        !playerAscend &&
        !playerDescend &&
        !playerTown &&
        !combinedAscend &&
        !combinedDescend &&
        !combinedTown
    ) {
        const directional = resolveConnectedRoomInDirection(
            game,
            levelState,
            constraints,
            levelId,
            currentRoomId,
            effectiveDir,
            { allowTraversal: true }
        );
        if (directional.roomId && !directional.blocked) {
            return { roomId: directional.roomId };
        }
        if (directional.blocked && directional.blocked !== 'level_edge') {
            directionalBlocked = directional;
        }
    }

    const hintNeighbor = neighborFromSceneHints(
        constraints,
        levelId,
        currentRoomId,
        combinedText,
        effectiveDir,
        levelState?.blueprint.rooms
    );
    if (
        hintNeighbor &&
        canEnterRoom(game, levelId, currentRoomId, hintNeighbor) &&
        !playerAscend &&
        !playerDescend &&
        !playerTown
    ) {
        return { roomId: hintNeighbor };
    }

    const labelMatch = extractDestinationLabel(combinedText);
    if (labelMatch) {
        const byLabel = roomIdFromLabel(constraints, levelId, labelMatch);
        if (byLabel && canEnterRoom(game, levelId, currentRoomId, byLabel)) {
            return { roomId: byLabel };
        }
    }

    const transitionText =
        effectiveDir && !playerAscend && !playerDescend && !playerTown && playerText
            ? playerText
            : combinedText;
    const crossLevel = findBlueprintLevelTransition(
        constraints,
        levelId,
        currentRoomId,
        transitionText
    );
    if (crossLevel) {
        return {
            roomId: crossLevel.toRoomId,
            levelTransition: {
                fromRoomId: crossLevel.fromRoomId ?? currentRoomId,
                toLevelId: crossLevel.toLevelId,
                toRoomId: crossLevel.toRoomId
            }
        };
    }

    if (directionalBlocked?.roomId) {
        return { blocked: true };
    }

    return {};
}

function resolveBookkeepingMoveTarget(
    game: GameRecord,
    constraints: ScenarioLevelConstraints,
    levelId: string,
    locationId: string,
    labelFromDiscover?: string
): string | undefined {
    const levelState = getActiveLevelState(game);
    if (!levelState?.blueprint.rooms.some((r) => r.id === locationId)) {
        if (labelFromDiscover) {
            return roomIdFromLabel(constraints, levelId, labelFromDiscover);
        }
        return roomIdFromLabel(constraints, levelId, locationId.replace(/-/g, ' '));
    }
    return locationId;
}

function dedupeReveal(
    reveal: NonNullable<MapUpdate['reveal']>
): NonNullable<MapUpdate['reveal']> {
    const seen = new Set<string>();
    return reveal.filter((r) => {
        const id = r.roomId.trim();
        if (!id || seen.has(id)) return false;
        seen.add(id);
        return true;
    });
}

export interface InferBlueprintMapUpdateInput {
    game: GameRecord;
    narrative: string;
    playerTurns?: string;
    witnessingSlots: number[];
    bookkeepingMapUpdate?: MapUpdate;
    sheets: Record<string, import('../types').CharacterSheet>;
}

export function inferBlueprintMapUpdate(input: InferBlueprintMapUpdateInput): MapUpdate | undefined {
    if (!isBlueprintMode(input.game)) return undefined;
    const map = input.game.dnd.explorationMap;
    const levels = input.game.dnd.campaignLevels;
    if (!map || !levels) return undefined;

    const constraints = requireLevelConstraints(input.game.dnd.scenarioId);
    const levelId = levels.activeLevelId;
    const combinedText = [input.playerTurns, input.narrative].filter(Boolean).join('\n');
    if (!hasMovementLanguage(combinedText) && !hasBlueprintTravelIntent(combinedText)) {
        return undefined;
    }

    const movingSlots = inferMovingWitnessSlots(
        combinedText,
        input.witnessingSlots,
        input.sheets
    );
    if (movingSlots.length === 0) return undefined;

    const anchorSlot = movingSlots[0]!;
    const currentRoomId = map.positions[String(anchorSlot)];
    if (!currentRoomId) return undefined;

    const inferredDoors = inferDoorStatesFromText(combinedText, map, currentRoomId);
    const bk = input.bookkeepingMapUpdate;
    const mergedDoorStates = (): MapUpdate['doorStates'] | undefined => {
        const all = [...(bk?.doorStates ?? []), ...inferredDoors];
        return all.length ? all : undefined;
    };

    const travelDir = inferTravelDirection(combinedText, input.playerTurns);
    let targetRoomId: string | undefined;
    let levelTransition: MapUpdate['levelTransition'];

    const travelIntentAscend =
        hasBlueprintAscendIntent(combinedText) || hasBlueprintTownIntent(combinedText);
    const travelIntentDescend =
        hasBlueprintDescendIntent(combinedText) && !travelDir;
    if (travelIntentAscend || travelIntentDescend) {
        const crossLevel = findBlueprintLevelTransition(
            constraints,
            levelId,
            currentRoomId,
            combinedText
        );
        if (crossLevel) {
            const reveal: NonNullable<MapUpdate['reveal']> = [{ roomId: crossLevel.toRoomId }];
            if (currentRoomId !== crossLevel.toRoomId) {
                reveal.push({ roomId: currentRoomId });
            }
            const move: NonNullable<MapUpdate['move']> = movingSlots.map((slot) => ({
                slot: String(slot),
                locationId: crossLevel.toRoomId
            }));
            return {
                reveal: dedupeReveal(reveal),
                move,
                levelTransition: {
                    fromRoomId: crossLevel.fromRoomId ?? currentRoomId,
                    toLevelId: crossLevel.toLevelId,
                    toRoomId: crossLevel.toRoomId
                },
                doorStates: mergedDoorStates(),
                present: bk?.present,
                clearPresent: bk?.clearPresent,
                landmarks: bk?.landmarks,
                entityStates: bk?.entityStates
            };
        }
    }

    if (bk?.move?.length) {
        for (const m of bk.move) {
            const resolved = resolveBookkeepingMoveTarget(
                input.game,
                constraints,
                levelId,
                m.locationId.trim(),
                bk.discover?.find((d) => d.id === m.locationId)?.label
            );
            if (resolved) {
                targetRoomId = resolved;
                break;
            }
        }
    }
    const activeState = getActiveLevelState(input.game);
    if (bk?.reveal?.length && !targetRoomId && activeState) {
        const r = bk.reveal[0]!.roomId.trim();
        if (activeState.blueprint.rooms.some((room) => room.id === r)) {
            targetRoomId = r;
        }
    }

    if (!targetRoomId) {
        const resolved = resolveTargetRoom(
            input.game,
            constraints,
            levelId,
            currentRoomId,
            combinedText,
            travelDir,
            input.playerTurns
        );
        if (resolved.blocked) {
            return undefined;
        }
        targetRoomId = resolved.roomId;
        levelTransition = resolved.levelTransition;
    }

    const targetLevelId = targetRoomId ? roomLevelId(constraints, targetRoomId) : undefined;
    const sameLevelMove =
        targetRoomId &&
        targetRoomId !== currentRoomId &&
        targetLevelId === levelId &&
        !levelTransition;
    if (sameLevelMove && !canEnterRoom(input.game, levelId, currentRoomId, targetRoomId)) {
        return undefined;
    }

    if (!targetRoomId && !levelTransition) {
        return undefined;
    }

    if (levelTransition && !levelTransition.toLevelId) {
        const crossLevel = findBlueprintLevelTransition(
            constraints,
            levelId,
            currentRoomId,
            combinedText
        );
        if (crossLevel) {
            levelTransition = {
                fromRoomId: crossLevel.fromRoomId ?? currentRoomId,
                toLevelId: crossLevel.toLevelId,
                toRoomId: crossLevel.toRoomId
            };
            targetRoomId = crossLevel.toRoomId;
        }
    }

    if (!targetRoomId) {
        return levelTransition ? { levelTransition } : undefined;
    }

    const reveal: NonNullable<MapUpdate['reveal']> = [{ roomId: targetRoomId }];
    if (currentRoomId && currentRoomId !== targetRoomId) {
        reveal.push({ roomId: currentRoomId });
    }
    if (travelDir && activeState) {
        const along = resolveConnectedRoomInDirection(
            input.game,
            activeState,
            constraints,
            levelId,
            currentRoomId,
            travelDir,
            { allowTraversal: true }
        );
        if (along.roomId && along.roomId !== targetRoomId) {
            reveal.push({ roomId: along.roomId });
        }
    }

    const move: NonNullable<MapUpdate['move']> = [];
    for (const slot of movingSlots) {
        move.push({ slot: String(slot), locationId: targetRoomId });
    }

    return {
        reveal: dedupeReveal(reveal),
        move: targetRoomId !== currentRoomId ? move : undefined,
        ...(levelTransition ? { levelTransition } : {}),
        doorStates: mergedDoorStates(),
        present: bk?.present,
        clearPresent: bk?.clearPresent,
        landmarks: bk?.landmarks,
        entityStates: bk?.entityStates
    };
}
