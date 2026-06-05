import type { ResolvedRoll } from '../dice/resolveRolls';
import { listRoomExitsForSlot, type RoomExitView } from '../map/view/explorationMapFormat';
import { connectionKey } from '../map/directions/mapDirections';
import type { GameRecord } from '../types';
import { isMovementNone, type PlayerBeatPlan } from './playerBeatPlan';
import {
    applyDoorStatesFromBeatPlan,
    mergeDoorStates,
    normalizeBeatPlanDoorStates,
    type BeatPlanDoorState
} from './applyDoorStatesFromBeatPlan';
import { inferDoorStatesForBeatPlanMovement } from './inferDoorStatesForBeatPlanMovement';

export type { BeatPlanDoorState };

export interface BeatPlanDoorMovementResult {
    beatPlan: PlayerBeatPlan;
    doorsApplied: boolean;
}

export function blockedClosedDoorExitsForSlot(
    game: GameRecord,
    anchorSlot: number
): RoomExitView[] {
    return listRoomExitsForSlot(game, anchorSlot).filter(
        (e) => e.blocked && e.blockReason === 'closed_door' && e.direction
    );
}

export function beatPlanHasCheckRolls(plan: PlayerBeatPlan): boolean {
    return plan.rolls.some((r) => r.kind === 'check');
}

/** Door apply waits for roll resolution when check rolls may gate passage changes. */
export function shouldDeferBeatPlanDoorApply(
    game: GameRecord,
    plan: PlayerBeatPlan,
    anchorSlot: number
): boolean {
    if (!beatPlanHasCheckRolls(plan)) return false;
    if (normalizeBeatPlanDoorStates(game, plan.doorStates).length > 0) return true;
    return blockedClosedDoorExitsForSlot(game, anchorSlot).length > 0;
}

export function checkRollsAllowDoorApply(
    beatPlan: PlayerBeatPlan,
    resolvedRolls: ResolvedRoll[]
): boolean {
    const plannedChecks = beatPlan.rolls.filter((r) => r.kind === 'check');
    if (plannedChecks.length === 0) return true;

    const resolvedById = new Map(resolvedRolls.map((r) => [r.id, r]));
    return plannedChecks.some((planned) => {
        const resolved = resolvedById.get(planned.id);
        if (!resolved || resolved.skipped) return false;
        if (resolved.success === false) return false;
        return true;
    });
}

function inferDoorStatesFromSuccessfulCheck(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    resolvedRolls: ResolvedRoll[],
    anchorSlot: number
): BeatPlanDoorState[] {
    if (!isMovementNone(beatPlan.movement)) return [];
    if (normalizeBeatPlanDoorStates(game, beatPlan.doorStates).length > 0) return [];
    if (!checkRollsAllowDoorApply(beatPlan, resolvedRolls)) return [];

    const blocked = blockedClosedDoorExitsForSlot(game, anchorSlot);
    if (blocked.length !== 1) return [];

    const roomId = game.dnd.explorationMap?.positions[String(anchorSlot)]?.trim();
    if (!roomId) return [];

    const exit = blocked[0]!;
    return [{ from: roomId, to: exit.roomId, open: true }];
}

/** Merge movement-inferred, beat-plan, and successful-check door states into the plan. */
export function mergeBeatPlanDoorStatesIntoPlan(
    game: GameRecord,
    plan: PlayerBeatPlan,
    anchorSlot: number,
    resolvedRolls?: ResolvedRoll[]
): { plan: PlayerBeatPlan; injected: BeatPlanDoorState[] } {
    const fromMovement = inferDoorStatesForBeatPlanMovement(game, plan.movement, anchorSlot);
    const fromPlan = normalizeBeatPlanDoorStates(game, plan.doorStates);
    const fromChecks =
        resolvedRolls != null
            ? inferDoorStatesFromSuccessfulCheck(game, plan, resolvedRolls, anchorSlot)
            : [];

    const merged = mergeDoorStates(fromChecks, mergeDoorStates(fromMovement, fromPlan));
    const priorKeys = new Set(
        [...fromPlan, ...fromMovement].map((d) => connectionKey(d.from, d.to))
    );
    const injected = merged.filter((d) => !priorKeys.has(connectionKey(d.from, d.to)));

    if (
        merged.length === (plan.doorStates?.length ?? 0) &&
        injected.length === 0 &&
        fromPlan.length > 0
    ) {
        return { plan, injected: [] };
    }

    return { plan: { ...plan, doorStates: merged }, injected };
}

export function mergeBeatPlanDoorStatesFromResolvedChecks(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    resolvedRolls: ResolvedRoll[],
    anchorSlot: number
): BeatPlanDoorState[] {
    return mergeBeatPlanDoorStatesIntoPlan(game, beatPlan, anchorSlot, resolvedRolls).injected;
}

/** Infer door states from beat plan movement during prepare (before rolls). */
export function enrichBeatPlanDoorStates(
    game: GameRecord,
    plan: PlayerBeatPlan,
    anchorSlot: number
): PlayerBeatPlan {
    const inferred = inferDoorStatesForBeatPlanMovement(game, plan.movement, anchorSlot);
    if (inferred.length === 0) return plan;
    const planned = normalizeBeatPlanDoorStates(game, plan.doorStates);
    const merged = mergeDoorStates(inferred, planned);
    if (merged.length === (plan.doorStates?.length ?? 0) && planned.length > 0) {
        return plan;
    }
    return { ...plan, doorStates: merged };
}

/** Apply beat-plan door states when not deferred to the movement phase. */
export function applyBeatPlanDoorsAtBeat(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    presentSlots: number[],
    anchorSlot: number
): boolean {
    if (shouldDeferBeatPlanDoorApply(game, beatPlan, anchorSlot)) return false;
    return applyDoorStatesFromBeatPlan(game, beatPlan, presentSlots);
}

/** Merge inferred door states and apply when rolls allow (movement phase). */
export function applyBeatPlanDoorsAtMovement(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number,
    presentSlots: number[],
    resolvedRolls: ResolvedRoll[]
): BeatPlanDoorMovementResult {
    const mergeResult = mergeBeatPlanDoorStatesIntoPlan(
        game,
        beatPlan,
        anchorSlot,
        resolvedRolls
    );
    const plan = mergeResult.injected.length > 0 ? mergeResult.plan : beatPlan;

    const defer = shouldDeferBeatPlanDoorApply(game, plan, anchorSlot);
    const hasDoors = normalizeBeatPlanDoorStates(game, plan.doorStates).length > 0;
    const allowDoors = checkRollsAllowDoorApply(plan, resolvedRolls);
    const doorsApplied =
        hasDoors &&
        allowDoors &&
        (defer || mergeResult.injected.length > 0) &&
        applyDoorStatesFromBeatPlan(game, plan, presentSlots);

    return { beatPlan: plan, doorsApplied };
}
