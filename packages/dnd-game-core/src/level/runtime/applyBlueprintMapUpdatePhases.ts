import type { MapUpdate } from '../../bookkeeping/schema';
import type { GameRecord, Scenario } from '../../types';
import type { ScenarioLevelConstraints } from '../types';
import { roomLevelId, roomsOnShortestPath } from '../constraints/levelConstraints';
import {
    allKnownRoomIds,
    applyBlueprintLevelTransition,
    getActiveLevelState,
    projectActiveBlueprintMap
} from '../levelState';
import { applyMapUpdate } from '../../map/explorationMap';

export function parseMemberSlots(witnessingSlots: string[]): number[] {
    return witnessingSlots.map((s) => parseInt(s, 10)).filter((n) => !Number.isNaN(n));
}

export function inferTransitionFromMoves(
    moves: MapUpdate['move'],
    constraints: ScenarioLevelConstraints,
    activeLevelId: string
): MapUpdate['levelTransition'] | undefined {
    if (!moves?.length) return undefined;
    for (const move of moves) {
        const toRoomId = move.locationId.trim();
        const toLevelId = roomLevelId(constraints, toRoomId);
        if (!toLevelId || toLevelId === activeLevelId) continue;
        const match = constraints.levelTransitions.find(
            (t) => t.toLevelId === toLevelId && t.toRoomId === toRoomId
        );
        if (match) {
            return {
                fromRoomId: match.fromRoomId,
                toLevelId: match.toLevelId,
                toRoomId: match.toRoomId
            };
        }
    }
    return undefined;
}

export function collectRoomsToReveal(
    update: MapUpdate,
    moves: MapUpdate['move'],
    constraints: ScenarioLevelConstraints,
    activeLevelId: string,
    game: GameRecord,
    previousPositions: Record<string, string>
): string[] {
    const roomsToReveal = new Set<string>();
    for (const reveal of update.reveal ?? []) {
        const roomId = reveal.roomId.trim();
        if (!roomId || !allKnownRoomIds(game).has(roomId)) continue;
        if (roomLevelId(constraints, roomId) === activeLevelId) {
            roomsToReveal.add(roomId);
        }
    }
    for (const move of moves ?? []) {
        const toRoomId = move.locationId.trim();
        if (!toRoomId || !allKnownRoomIds(game).has(toRoomId)) continue;
        const toLevelId = roomLevelId(constraints, toRoomId);
        if (toLevelId !== activeLevelId) continue;
        roomsToReveal.add(toRoomId);
        const fromRoomId = previousPositions[move.slot];
        if (!fromRoomId) continue;
        const fromLevelId = roomLevelId(constraints, fromRoomId);
        if (fromLevelId === activeLevelId) {
            for (const roomId of roomsOnShortestPath(
                constraints,
                activeLevelId,
                fromRoomId,
                toRoomId
            )) {
                roomsToReveal.add(roomId);
            }
        }
    }
    return [...roomsToReveal];
}

export function applyBlueprintPositionUpdates(
    game: GameRecord,
    moves: MapUpdate['move'],
    memberSlots: number[]
): void {
    const nextPositions: Record<string, string> = {};
    for (const [slot, roomId] of Object.entries(game.dnd.explorationMap?.positions ?? {})) {
        if (roomId && game.dnd.explorationMap?.locations[roomId]) {
            nextPositions[slot] = roomId;
        }
    }
    for (const move of moves ?? []) {
        const toRoomId = move.locationId.trim();
        if (toRoomId && game.dnd.explorationMap?.locations[toRoomId]) {
            nextPositions[move.slot] = toRoomId;
        }
    }
    projectActiveBlueprintMap(game, memberSlots, nextPositions);
}

export function applyLevelTransitionIfNeeded(
    game: GameRecord,
    scenario: Scenario,
    transition: MapUpdate['levelTransition'] | undefined,
    memberSlots: number[]
): void {
    if (!transition?.toLevelId || !transition.toRoomId) return;
    applyBlueprintLevelTransition(
        game,
        scenario,
        {
            fromRoomId: transition.fromRoomId,
            toLevelId: transition.toLevelId,
            toRoomId: transition.toRoomId
        },
        memberSlots
    );
}

export function filterMovesForTransitionLevel(
    moves: MapUpdate['move'],
    constraints: ScenarioLevelConstraints,
    transition: MapUpdate['levelTransition'] | undefined
): MapUpdate['move'] {
    if (!moves?.length || !transition?.toLevelId || !constraints) return moves;
    return moves.filter(
        (m) => roomLevelId(constraints, m.locationId.trim()) === transition.toLevelId
    );
}

export function applyBlueprintMapMoves(
    game: GameRecord,
    moves: MapUpdate['move'],
    memberSlots: number[]
): void {
    if (!game.dnd.explorationMap || !moves?.length) return;
    const validMoves = moves.filter((m) =>
        Boolean(game.dnd.explorationMap!.locations[m.locationId.trim()])
    );
    if (validMoves.length > 0) {
        applyMapUpdate(game.dnd.explorationMap, { move: validMoves }, memberSlots);
    }
}

export function applyBlueprintDoorAndPresence(
    game: GameRecord,
    update: MapUpdate,
    memberSlots: number[]
): void {
    if (!game.dnd.explorationMap) return;
    const doorAndPresence: MapUpdate = {
        doorStates: update.doorStates,
        present: update.present,
        clearPresent: update.clearPresent,
        landmarks: update.landmarks
    };
    applyMapUpdate(game.dnd.explorationMap, doorAndPresence, memberSlots);
}

export function getActiveLevelContext(game: GameRecord) {
    const levelState = getActiveLevelState(game);
    const activeLevelId = game.dnd.campaignLevels?.activeLevelId;
    return { levelState, activeLevelId };
}
