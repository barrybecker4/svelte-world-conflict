import { resolveDifficulty } from '../../game/difficulty';
import {
    mergeClientMovementIntoBeatPlan,
    movementIntentFromBatch
} from '../../turn/plan/clientMovementIntent';
import type {
    BookkeepingIntegrityContext,
    BookkeepingValidationContext,
    BuildBookkeepingIntegrityContextInput
} from './types';

export function buildBookkeepingIntegrityContext(
    input: BuildBookkeepingIntegrityContextInput
): BookkeepingIntegrityContext {
    const anchorSlot = input.presentSlots[0];
    const userBatch = input.userBatch ?? [];
    const beatPlan = mergeClientMovementIntoBeatPlan(input.beatPlan, userBatch, input.game, anchorSlot);
    return {
        game: input.game,
        beatPlan,
        sheets: input.game.dnd.sheets,
        presentSlots: input.presentSlots,
        anchorSlot,
        clientMovementIntent: movementIntentFromBatch(userBatch, input.game, anchorSlot),
        movementSource: input.movementSource,
        regroupAlreadyApplied: input.regroupAlreadyApplied ?? false,
        partyGroupCount: input.partyGroupCount ?? input.game.dnd.party?.groups.length ?? 1,
        difficulty: input.difficulty ?? resolveDifficulty(input.game.dnd),
        resolvedRolls: input.resolvedRolls ?? [],
        oocOnlyBeat: input.oocOnlyBeat ?? false,
        oocKnowledgeBeat: input.oocKnowledgeBeat ?? false,
        skipSheetDeltaChecks: input.skipSheetDeltaChecks ?? false
    };
}

export function validationContextFromIntegrity(
    ctx: BookkeepingIntegrityContext,
    overrides?: Partial<BookkeepingValidationContext>
): BookkeepingValidationContext {
    return {
        sheets: ctx.sheets,
        beatPlan: ctx.beatPlan,
        game: ctx.game,
        anchorSlot: ctx.anchorSlot,
        clientMovementIntent: ctx.clientMovementIntent,
        movementSource: ctx.movementSource,
        regroupAlreadyApplied: ctx.regroupAlreadyApplied,
        partyGroupCount: ctx.partyGroupCount,
        difficulty: ctx.difficulty,
        resolvedRolls: ctx.resolvedRolls,
        oocOnlyBeat: ctx.oocOnlyBeat,
        skipSheetDeltaChecks: ctx.skipSheetDeltaChecks,
        ...overrides
    };
}
