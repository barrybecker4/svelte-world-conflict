import type { BookkeepingDiff } from '../../bookkeeping/schema';
import { memberSlotsFromSheets } from '../../sheet/memberSlots';
import type { ChatMessage, GameRecord, Scenario } from '../../types';
import type { BeatPlanPartyResult, MovementResolutionResult } from '../apply/applyPlayerBeatPlan';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import { prepareBeatPlanForServer, type PrepareBeatPlanOptions } from './prepareBeatPlan';
import {
    applyStructuredBeatPlanPhase,
    type StructuredBeatPlanApplyInput,
    type StructuredBeatPlanApplyResult
} from './structuredBeatPlanPhase';
import {
    applyStructuredBookkeepingPhase,
    type StructuredBookkeepingApplyInput,
    type StructuredBookkeepingApplyResult
} from './structuredBookkeepingPhase';
import {
    applyStructuredMovementPhase,
    type StructuredMovementApplyInput,
    type StructuredMovementApplyResult
} from './structuredMovementPhase';

export type { BeatPlanPartyResult, MovementResolutionResult, PrepareBeatPlanOptions };
export type {
    StructuredBeatPlanApplyInput,
    StructuredBeatPlanApplyResult,
    StructuredMovementApplyInput,
    StructuredMovementApplyResult,
    StructuredBookkeepingApplyInput,
    StructuredBookkeepingApplyResult
};
export {
    prepareBeatPlanForServer,
    applyStructuredBeatPlanPhase,
    applyStructuredMovementPhase,
    applyStructuredBookkeepingPhase
};

export {
    finalizePlayerBeatPlan,
    resolveDoorLifecycle
} from '../finalize/playerBeatPlanFinalizer';


export interface ApplyStructuredServerBeatInput {
    game: GameRecord;
    beatPlan: PlayerBeatPlan;
    bookkeepingDiff: BookkeepingDiff;
    userBatch?: ChatMessage[];
    presentSlots?: number[];
    threadId?: string;
    oocOnlyBeat?: boolean;
    narrative?: string;
    playerTurns?: string;
    hpAtTurnStart?: Record<string, number>;
    rng?: () => number;
    scenario?: Scenario;
    beforeEarlyMovementApply?: StructuredMovementApplyInput['beforeEarlyMovementApply'];
}

export interface ApplyStructuredServerBeatResult {
    beat: StructuredBeatPlanApplyResult;
    movement: StructuredMovementApplyResult;
    bookkeeping: StructuredBookkeepingApplyResult;
}

/** Full deterministic server apply chain (no LLM). For integration tests and worker orchestration. */
export async function applyStructuredServerBeat(
    input: ApplyStructuredServerBeatInput
): Promise<ApplyStructuredServerBeatResult> {
    const presentSlots = input.presentSlots ?? memberSlotsFromSheets(input.game);
    const threadId = input.threadId ?? 'main';

    const beat = applyStructuredBeatPlanPhase({
        game: input.game,
        beatPlan: input.beatPlan,
        userBatch: input.userBatch,
        presentSlots,
        oocOnlyBeat: input.oocOnlyBeat,
        scenario: input.scenario
    });

    if (beat.partyResult.followUpTurns.length > 0) {
        throw new Error('applyStructuredServerBeat does not handle party split follow-up turns; run beats per thread');
    }

    const movement = await applyStructuredMovementPhase({
        game: input.game,
        beatPlan: beat.beatPlan,
        userBatch: input.userBatch,
        presentSlots,
        oocOnlyBeat: input.oocOnlyBeat,
        hpAtTurnStart: input.hpAtTurnStart,
        rng: input.rng,
        beforeEarlyMovementApply: input.beforeEarlyMovementApply
    });

    const bookkeeping = await applyStructuredBookkeepingPhase({
        game: input.game,
        diff: input.bookkeepingDiff,
        beatPlan: movement.beatPlan,
        userBatch: input.userBatch,
        presentSlots,
        threadId,
        oocOnlyBeat: input.oocOnlyBeat,
        narrative: input.narrative,
        playerTurns: input.playerTurns,
        validatedMovement: movement.validatedMovement,
        movementAlreadyApplied: movement.movementAlreadyApplied,
        resolvedRolls: movement.resolvedRolls,
        partyRegrouped: beat.partyResult.regrouped,
        hpAtTurnStart: input.hpAtTurnStart,
        scenario: input.scenario
    });

    return { beat, movement, bookkeeping };
}
