import type { GameRecord } from '../../types';
import { resolveConnectedRoomInDirection } from '../../level/blueprintMovement';
import { requireLevelConstraints } from '../../level/constraints/levelConstraints';
import { getActiveLevelState } from '../../level/levelState';
import { connectionKey } from '../../map/directions/mapDirections';
import type { BeatPlanDoorState } from './applyDoorStatesFromBeatPlan';
import { isMovementNone, type PlayerBeatPlanMovement } from '../plan/playerBeatPlan';

/** When beat plan compass steps cross closed doors, infer doorStates (structured JSON only). Named destinationRoomId travel requires explicit doorStates or a successful check. */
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

    return [...byKey.values()];
}
