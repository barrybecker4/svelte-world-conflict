import type { GameRecord } from '../types';
import { resolveConnectedRoomInDirection } from '../level/blueprintDirection';
import { pathMovementBlockReason } from '../level/blueprintMovementBlock';
import { requireLevelConstraints, roomsOnShortestPath } from '../level/levelConstraints';
import { getActiveLevelState } from '../level/levelState';
import { connectionKey } from '../map/mapDirections';
import type { BeatPlanDoorState } from './applyDoorStatesFromBeatPlan';
import { isMovementNone, type PlayerBeatPlanMovement } from './playerBeatPlan';

/** When beat plan movement crosses closed doors, infer doorStates (structured JSON only). */
export function inferDoorStatesForBeatPlanMovement(
    game: GameRecord,
    movement: PlayerBeatPlanMovement,
    anchorSlot: number
): BeatPlanDoorState[] {
    if (isMovementNone(movement)) return [];

    const map = game.dnd.explorationMap;
    const levelState = getActiveLevelState(game);
    const levels = game.dnd.campaignLevels;
    if (!map || !levelState || !levels) return [];

    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const fromRoomId = map.positions[String(anchorSlot)]?.trim();
    if (!fromRoomId) return [];

    const levelId = levels.activeLevelId;
    const byKey = new Map<string, BeatPlanDoorState>();

    const add = (from: string, to: string) => {
        const key = connectionKey(from, to);
        if (!byKey.has(key)) {
            byKey.set(key, { from, to, open: true });
        }
    };

    let current = fromRoomId;
    for (const direction of movement.steps ?? []) {
        const step = resolveConnectedRoomInDirection(
            game,
            levelState,
            constraints,
            levelId,
            current,
            direction,
            { allowTraversal: false }
        );
        if (!step.roomId) break;
        if (step.blocked === 'closed_door') {
            add(current, step.roomId);
        } else if (step.blocked) {
            break;
        }
        current = step.roomId;
    }

    const destination = movement.destinationRoomId?.trim();
    if (destination && destination !== fromRoomId) {
        const path = roomsOnShortestPath(constraints, levelId, fromRoomId, destination);
        for (let i = 0; i < path.length - 1; i++) {
            const from = path[i]!;
            const to = path[i + 1]!;
            const block = pathMovementBlockReason(
                game,
                levelState,
                constraints,
                levelId,
                from,
                to,
                { allowTraversal: false }
            );
            if (block === 'closed_door') {
                add(from, to);
            } else if (block) {
                break;
            }
        }
    }

    return [...byKey.values()];
}
