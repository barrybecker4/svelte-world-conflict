import type { CharacterSheet, GameRecord } from '../../types';
import {
    isMovementNone,
    type MovementIntent,
    type PlayerBeatPlanMovement
} from '../../turn/playerBeatPlan';
import { isBlueprintMode } from '../levelState';
import {
    resolveBlueprintMovementFromIntent
} from './blueprintMovementResolver';
import { resolveFreeformMovementFromIntent } from './freeformMovementResolver';
import type { PlayerMovementResolution } from './movementResolutionTypes';

function movingSlotsFromBeatPlan(movement: MovementIntent, witnessingSlots: number[]): number[] {
    if (movement.slots?.length) {
        const want = new Set(movement.slots);
        const filtered = witnessingSlots.filter((s) => want.has(String(s)));
        if (filtered.length > 0) return filtered;
    }
    return witnessingSlots;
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
