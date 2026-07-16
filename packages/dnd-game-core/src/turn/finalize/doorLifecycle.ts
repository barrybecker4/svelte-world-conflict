import type { ResolvedRoll } from '../../dice/resolveRolls';
import type { GameRecord } from '../../types';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import {
    applyBeatPlanDoorsAtBeat,
    applyBeatPlanDoorsAtMovement,
    enrichBeatPlanDoorStates,
    mergeBeatPlanDoorStatesIntoPlan,
    type BeatPlanDoorState
} from '../doors/beatPlanDoors';
import { normalizeBeatPlanDoorStates } from '../doors/applyDoorStatesFromBeatPlan';

export type DoorLifecyclePhase = 'beat' | 'movement' | 'bookkeeping';

export interface ResolveDoorLifecycleOptions {
    phase: DoorLifecyclePhase;
    presentSlots: number[];
    anchorSlot: number;
    resolvedRolls?: ResolvedRoll[];
}

export interface DoorLifecycleResult {
    plan: PlayerBeatPlan;
    doorsApplied: boolean;
    /** Door states suitable for merging into a BookkeepingDiff mapUpdate. */
    doorStatesForDiff: BeatPlanDoorState[];
}

/**
 * Single seam for beat-plan door timing across beat / movement / bookkeeping.
 * Behavior matches the previous applyBeatPlanDoorsAt* + policy merge helpers.
 */
export function resolveDoorLifecycle(
    game: GameRecord,
    plan: PlayerBeatPlan,
    opts: ResolveDoorLifecycleOptions
): DoorLifecycleResult {
    const { phase, presentSlots, anchorSlot, resolvedRolls } = opts;

    if (phase === 'beat') {
        const doorsApplied = applyBeatPlanDoorsAtBeat(game, plan, presentSlots, anchorSlot);
        return {
            plan,
            doorsApplied,
            doorStatesForDiff: normalizeBeatPlanDoorStates(game, plan.doorStates)
        };
    }

    if (phase === 'movement') {
        const result = applyBeatPlanDoorsAtMovement(game, plan, anchorSlot, presentSlots, resolvedRolls ?? []);
        return {
            plan: result.beatPlan,
            doorsApplied: result.doorsApplied,
            doorStatesForDiff: normalizeBeatPlanDoorStates(game, result.beatPlan.doorStates)
        };
    }

    // bookkeeping: merge inferred + check-gated doors into the plan; do not apply to map here.
    const { plan: mergedPlan } = mergeBeatPlanDoorStatesIntoPlan(game, plan, anchorSlot, resolvedRolls);
    return {
        plan: mergedPlan,
        doorsApplied: false,
        doorStatesForDiff: normalizeBeatPlanDoorStates(game, mergedPlan.doorStates)
    };
}

/** Prepare-time enrich only (no apply). Used by finalizePlayerBeatPlan. */
export function enrichDoorsForFinalize(
    game: GameRecord,
    plan: PlayerBeatPlan,
    anchorSlot: number
): PlayerBeatPlan {
    return enrichBeatPlanDoorStates(game, plan, anchorSlot);
}
