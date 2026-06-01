import type { ResolvedRoll } from '../dice/resolveRolls';
import type { GameRecord } from '../types';
import type { PlayerBeatPlan } from './playerBeatPlan';
import {
    applyDoorStatesFromBeatPlan,
    normalizeBeatPlanDoorStates
} from './applyDoorStatesFromBeatPlan';
import {
    checkRollsAllowDoorApply,
    mergeDoorStatesIntoBeatPlan,
    shouldDeferDoorApplyToMovementPhase
} from './doorStateSync';

export interface MovementDoorApplyResult {
    beatPlan: PlayerBeatPlan;
    doorsApplied: boolean;
}

/** Merge inferred door states and apply when rolls allow (movement phase). */
export function applyDoorsAtMovementPhase(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number,
    presentSlots: number[],
    resolvedRolls: ResolvedRoll[]
): MovementDoorApplyResult {
    const mergeResult = mergeDoorStatesIntoBeatPlan(game, beatPlan, anchorSlot, resolvedRolls);
    let plan = mergeResult.injected.length > 0 ? mergeResult.plan : beatPlan;

    const defer = shouldDeferDoorApplyToMovementPhase(game, plan, anchorSlot);
    const hasDoors = normalizeBeatPlanDoorStates(game, plan.doorStates).length > 0;
    const allowDoors = checkRollsAllowDoorApply(plan, resolvedRolls);
    const shouldApply =
        hasDoors &&
        allowDoors &&
        (defer || mergeResult.injected.length > 0) &&
        applyDoorStatesFromBeatPlan(game, plan, presentSlots);

    return { beatPlan: plan, doorsApplied: shouldApply };
}
