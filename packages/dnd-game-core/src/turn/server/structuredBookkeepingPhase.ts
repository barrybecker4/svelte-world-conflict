import type { BookkeepingDiff } from '../../bookkeeping/schema';
import {
    applyBookkeepingIntegrity,
    type BookkeepingIntegrityResult
} from '../../bookkeeping/integrity/applyBookkeepingIntegrity';
import { buildBookkeepingIntegrityContext } from '../../bookkeeping/integrity/bookkeepingIntegrityContext';
import type { ResolvedRoll } from '../../dice/resolveRolls';
import type { PlayerMovementResolution } from '../../level/resolvePlayerMovement';
import type { ChatMessage, GameRecord, Scenario } from '../../types';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';

export interface StructuredBookkeepingApplyInput {
    game: GameRecord;
    diff: BookkeepingDiff;
    beatPlan: PlayerBeatPlan;
    userBatch?: ChatMessage[];
    presentSlots: number[];
    threadId: string;
    oocOnlyBeat?: boolean;
    oocKnowledgeBeat?: boolean;
    narrative?: string;
    playerTurns?: string;
    validatedMovement?: PlayerMovementResolution;
    movementAlreadyApplied?: boolean;
    resolvedRolls?: ResolvedRoll[];
    partyRegrouped?: boolean;
    hpAtTurnStart?: Record<string, number>;
    scenario?: Scenario;
    now?: number;
    /** Clear bookkeeping levelTransition after external prep (worker). */
    stripBookkeepingLevelTransition?: boolean;
    /** Runs after policy/merges, before applyBookkeepingDiff (e.g. blueprint level generation). */
    beforeApply?: (
        appliedDiff: BookkeepingDiff,
        game: GameRecord
    ) => BookkeepingDiff | void | Promise<BookkeepingDiff | void>;
}

export type StructuredBookkeepingApplyResult = BookkeepingIntegrityResult;

/** @deprecated Prefer applyBookkeepingIntegrity with an explicit BookkeepingIntegrityContext. */
export async function applyStructuredBookkeepingPhase(
    input: StructuredBookkeepingApplyInput
): Promise<StructuredBookkeepingApplyResult> {
    const ctx = buildBookkeepingIntegrityContext({
        game: input.game,
        beatPlan: input.beatPlan,
        userBatch: input.userBatch,
        presentSlots: input.presentSlots,
        resolvedRolls: input.resolvedRolls,
        oocOnlyBeat: input.oocOnlyBeat,
        oocKnowledgeBeat: input.oocKnowledgeBeat,
        regroupAlreadyApplied: input.partyRegrouped
    });

    return applyBookkeepingIntegrity({
        game: input.game,
        diff: input.diff,
        ctx,
        threadId: input.threadId,
        narrative: input.narrative,
        playerTurns: input.playerTurns,
        validatedMovement: input.validatedMovement,
        movementAlreadyApplied: input.movementAlreadyApplied,
        hpAtTurnStart: input.hpAtTurnStart,
        scenario: input.scenario,
        now: input.now,
        userBatch: input.userBatch,
        stripBookkeepingLevelTransition: input.stripBookkeepingLevelTransition,
        beforeApply: input.beforeApply
    });
}
