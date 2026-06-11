import { parseBookkeepingDiff, type BookkeepingDiff } from '@dnd/game-core/bookkeeping/schema';
import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import type { PlayerBeatPlan } from '@dnd/game-core/turn/plan/playerBeatPlan';
import type { GameDifficulty } from '@dnd/game-core/game/difficulty';
import type { ResolvedRoll } from '@dnd/game-core/dice/resolveRolls';
import type { MovementResolutionSource } from '@dnd/game-core/turn/apply/applyPlayerBeatPlan';
import { mergeClientMovementIntoBeatPlan, movementIntentFromBatch } from '@dnd/game-core/turn/plan/clientMovementIntent';
import {
    buildBookkeepingSystem,
    buildBookkeepingSchemaHint,
    buildBookkeepingUserFromBatch
} from '../../prompts';
import { validateBookkeepingDiff } from '../../validation/validateBookkeepingDiff';
import { formatBookkeepingCorrectionBlock } from '../../validation/formatCorrection';
import { isBlueprintMode } from '@dnd/game-core/level/levelState';
import type { LLMProvider } from '../../llm';
import { structuredParseErrorDetail } from '../../llm/structuredLlmDebug';
import { dndWarn } from '../../dndLog';
import { generateBookkeepingDiffWithRetry } from '../generateBookkeepingDiff';
import type { BookkeepingValidationWarning } from '../../validation/types';

export type GenerateBookkeepingInput = {
    gameId: string;
    threadId: string;
    game: GameRecord;
    narrative: string;
    userBatch: ChatMessage[];
    beatPlan: PlayerBeatPlan;
    provider: LLMProvider;
    oocOnlyBeat: boolean;
    oocKnowledgeBeat: boolean;
    difficulty: GameDifficulty;
    anchorSlot: number | undefined;
    movementSource: MovementResolutionSource | undefined;
    regroupAlreadyApplied: boolean;
    partyGroupCount: number;
    resolvedRolls: ResolvedRoll[];
};

function validationContext(input: GenerateBookkeepingInput, beatPlan: PlayerBeatPlan) {
    return {
        sheets: input.game.dnd.sheets,
        beatPlan,
        game: input.game,
        anchorSlot: input.anchorSlot,
        clientMovementIntent: movementIntentFromBatch(input.userBatch, input.game, input.anchorSlot),
        movementSource: input.movementSource,
        regroupAlreadyApplied: input.regroupAlreadyApplied,
        partyGroupCount: input.partyGroupCount,
        difficulty: input.difficulty,
        resolvedRolls: input.resolvedRolls,
        oocOnlyBeat: input.oocOnlyBeat,
        skipSheetDeltaChecks: true as const
    };
}

function correctionWarnings(warnings: BookkeepingValidationWarning[]) {
    return warnings.filter(
        (w) =>
            w.code.startsWith('door_state') ||
            w.code.startsWith('defeated_entities') ||
            w.code.startsWith('objectives_complete')
    );
}

export async function generateAndValidateBookkeepingDiff(
    input: GenerateBookkeepingInput
): Promise<{ diff: BookkeepingDiff; validationWarnings: BookkeepingValidationWarning[] }> {
    const bookkeepingSystem = buildBookkeepingSystem({
        oocOnlyBeat: input.oocOnlyBeat,
        oocKnowledgeBeat: input.oocKnowledgeBeat,
        blueprintMode: isBlueprintMode(input.game),
        difficulty: input.difficulty
    });
    const bookkeepingUser = buildBookkeepingUserFromBatch(
        input.narrative,
        input.userBatch,
        input.game,
        input.beatPlan
    );
    const schemaHint = buildBookkeepingSchemaHint({ difficulty: input.difficulty });
    let diff = await generateBookkeepingDiffWithRetry(input.gameId, input.threadId, input.provider, {
        system: bookkeepingSystem,
        user: bookkeepingUser,
        schemaHint
    });

    const mergedPlan = mergeClientMovementIntoBeatPlan(
        input.beatPlan,
        input.userBatch,
        input.game,
        input.anchorSlot
    );
    let validationWarnings = validateBookkeepingDiff(input.narrative, diff, validationContext(input, mergedPlan));

    const toCorrect = correctionWarnings(validationWarnings);
    if (toCorrect.length > 0) {
        dndWarn(input.gameId, 'bookkeeping_validation', {
            codes: toCorrect.map((w) => w.code),
            threadId: input.threadId,
            attempt: 0
        });
        const corrected = await input.provider
            .generateStructured({
                system: bookkeepingSystem,
                user: bookkeepingUser + formatBookkeepingCorrectionBlock(toCorrect),
                schemaHint,
                parse: parseBookkeepingDiff
            })
            .catch((e) => {
                dndWarn(input.gameId, 'bookkeeping_correction_parse_failed', {
                    threadId: input.threadId,
                    ...structuredParseErrorDetail(e)
                });
                return null;
            });
        if (corrected) diff = corrected;
        validationWarnings = validateBookkeepingDiff(
            input.narrative,
            diff,
            validationContext(input, mergedPlan)
        );
    }

    return { diff, validationWarnings };
}
