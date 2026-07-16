import { parseBookkeepingDiff, type BookkeepingDiff } from '@dnd/game-core/bookkeeping/schema';
import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import {
    softValidateBookkeepingDiff,
    type BookkeepingIntegrityContext,
    type BookkeepingValidationWarning
} from '@dnd/game-core/bookkeeping/integrity/bookkeepingIntegrity';
import { buildBookkeepingSystem, buildBookkeepingSchemaHint, buildBookkeepingUserFromBatch } from '../../prompts';
import { formatBookkeepingCorrectionBlock } from '../../validation/formatCorrection';
import { isBlueprintMode } from '@dnd/game-core/level/levelState';
import type { LLMProvider } from '../../llm';
import { structuredParseErrorDetail } from '../../llm/structuredLlmDebug';
import { dndWarn } from '../../dndLog';
import { generateBookkeepingDiffWithRetry } from '../generateBookkeepingDiff';

export type GenerateBookkeepingInput = {
    gameId: string;
    threadId: string;
    game: GameRecord;
    narrative: string;
    userBatch: ChatMessage[];
    integrityCtx: BookkeepingIntegrityContext;
    provider: LLMProvider;
};

function correctionWarnings(warnings: BookkeepingValidationWarning[]) {
    return warnings.filter(
        w =>
            w.code.startsWith('door_state') ||
            w.code.startsWith('defeated_entities') ||
            w.code.startsWith('objectives_complete')
    );
}

export async function generateAndValidateBookkeepingDiff(
    input: GenerateBookkeepingInput
): Promise<{ diff: BookkeepingDiff; validationWarnings: BookkeepingValidationWarning[] }> {
    const { integrityCtx } = input;
    const bookkeepingSystem = buildBookkeepingSystem({
        oocOnlyBeat: integrityCtx.oocOnlyBeat,
        oocKnowledgeBeat: integrityCtx.oocKnowledgeBeat,
        blueprintMode: isBlueprintMode(input.game),
        difficulty: integrityCtx.difficulty
    });
    const bookkeepingUser = buildBookkeepingUserFromBatch(
        input.narrative,
        input.userBatch,
        input.game,
        integrityCtx.beatPlan
    );
    const schemaHint = buildBookkeepingSchemaHint({ difficulty: integrityCtx.difficulty });
    let diff = await generateBookkeepingDiffWithRetry(input.gameId, input.threadId, input.provider, {
        system: bookkeepingSystem,
        user: bookkeepingUser,
        schemaHint
    });

    let validationWarnings = softValidateBookkeepingDiff(diff, integrityCtx, {
        narrative: input.narrative,
        skipSheetDeltaChecks: true
    });

    const toCorrect = correctionWarnings(validationWarnings);
    if (toCorrect.length > 0) {
        dndWarn(input.gameId, 'bookkeeping_validation', {
            codes: toCorrect.map(w => w.code),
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
            .catch(e => {
                dndWarn(input.gameId, 'bookkeeping_correction_parse_failed', {
                    threadId: input.threadId,
                    ...structuredParseErrorDetail(e)
                });
                return null;
            });
        if (corrected) diff = corrected;
        validationWarnings = softValidateBookkeepingDiff(diff, integrityCtx, {
            narrative: input.narrative,
            skipSheetDeltaChecks: true
        });
    }

    return { diff, validationWarnings };
}
