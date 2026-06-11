import { applySheetSyncToBookkeepingDiff } from '@dnd/game-core/bookkeeping/sync/sheetSync';
import { extractSheetSync } from '../../sheetSync/extractSheetSync';
import { isBlueprintMode } from '@dnd/game-core/level/levelState';
import { formatPlayerTurnsForBookkeeping } from '../../narrative/formatChatForLlm';
import { resolveDifficulty } from '@dnd/game-core/game/difficulty';
import { prepareBlueprintLevelTransitions } from '../../blueprintLevelLifecycle';
import { dndLog, dndWarn, dndError } from '../../dndLog';
import { applyStructuredBookkeepingPhase } from '@dnd/game-core/turn/server/applyStructuredServerBeat';
import { StructuredLlmParseError, structuredParseErrorDetail } from '../../llm/structuredLlmDebug';
import type { BeatPlanReady, DmTurnCtx, MovementPhaseResult, NarrativePhaseResult } from '../types';
import { generateAndValidateBookkeepingDiff } from './generateAndValidateDiff';
import {
    applyBookkeepingResult,
    deleteInvalidatedRefs,
    logBookkeepingDone
} from './applyBookkeepingResult';

export async function runBookkeepingPhase(
    ctx: DmTurnCtx,
    beat: BeatPlanReady,
    movement: MovementPhaseResult,
    narrativeResult: NarrativePhaseResult
): Promise<void> {
    const { gameId, host, game, userBatch, threadId, provider, oocOnlyBeat, oocKnowledgeBeat, scenario, presentSlots } =
        ctx;
    const { narrative } = narrativeResult;
    const { beatPlan, validatedMovement, movementAlreadyApplied, resolvedRolls, movementResolution } = movement;
    const { partyResult } = beat;

    dndLog(gameId, 'bookkeeping_start', { threadId });
    const bookkeepingStarted = Date.now();
    try {
        const difficulty = resolveDifficulty(game.dnd);
        const anchorSlot = presentSlots[0];
        const { diff: rawDiff, validationWarnings } = await generateAndValidateBookkeepingDiff({
            gameId,
            threadId,
            game,
            narrative,
            userBatch,
            beatPlan,
            provider,
            oocOnlyBeat,
            oocKnowledgeBeat,
            difficulty,
            anchorSlot,
            movementSource: movementResolution.source,
            regroupAlreadyApplied: partyResult.regrouped,
            partyGroupCount: game.dnd.party?.groups.length ?? 1,
            resolvedRolls
        });

        let diff = rawDiff;
        try {
            const sheetSync = await extractSheetSync(
                gameId,
                provider,
                narrative,
                userBatch,
                game,
                presentSlots,
                { oocOnlyBeat, oocKnowledgeBeat, beatPlan, threadId }
            );
            diff = applySheetSyncToBookkeepingDiff(diff, sheetSync);
        } catch (e) {
            const message = e instanceof Error ? e.message : String(e);
            dndWarn(gameId, 'sheet_sync_failed', { error: message, threadId });
            host.broadcastToThread(
                gameId,
                threadId,
                {
                    type: 'sessionWorkerWarning',
                    message: `Sheet sync could not apply character updates (${message}). Combat rolls and map changes still apply.`
                },
                game
            );
        }

        const visualRegistryBefore = game.dnd.visualRegistry ? { ...game.dnd.visualRegistry } : undefined;
        const validatedLevelTransition =
            validatedMovement.status === 'accepted' ? validatedMovement.mapUpdate.levelTransition : undefined;

        const bookkeeping = await applyStructuredBookkeepingPhase({
            game,
            diff,
            beatPlan,
            userBatch,
            presentSlots,
            threadId,
            oocOnlyBeat,
            narrative,
            playerTurns: formatPlayerTurnsForBookkeeping(userBatch, game.dnd.sheets),
            validatedMovement,
            movementAlreadyApplied,
            resolvedRolls,
            partyRegrouped: partyResult.regrouped,
            hpAtTurnStart: ctx.hpAtTurnStart,
            scenario,
            beforeApply: async (appliedDiff) => {
                const bookkeepingLevelTransition = appliedDiff.mapUpdate?.levelTransition;
                const levelTransitionForPrep = validatedLevelTransition ?? bookkeepingLevelTransition;
                if (scenario && isBlueprintMode(game) && levelTransitionForPrep) {
                    await prepareBlueprintLevelTransitions(
                        game,
                        scenario,
                        provider,
                        levelTransitionForPrep as Parameters<typeof prepareBlueprintLevelTransitions>[3]
                    );
                    if (bookkeepingLevelTransition && !validatedLevelTransition) {
                        return {
                            ...appliedDiff,
                            mapUpdate: appliedDiff.mapUpdate
                                ? { ...appliedDiff.mapUpdate, levelTransition: undefined }
                                : undefined
                        };
                    }
                }
            }
        });

        await deleteInvalidatedRefs(host, gameId, visualRegistryBefore, game.dnd.visualRegistry);
        await applyBookkeepingResult({
            host,
            gameId,
            threadId,
            game,
            narrative,
            userBatch,
            beatPlan,
            anchorSlot,
            movementSource: movementResolution.source,
            regroupAlreadyApplied: partyResult.regrouped,
            partyGroupCount: game.dnd.party?.groups.length ?? 1,
            difficulty,
            resolvedRolls,
            oocOnlyBeat,
            validationWarnings,
            provider,
            bookkeeping,
            diffCompressNow: diff.compressNow
        });
        logBookkeepingDone(gameId, threadId, bookkeepingStarted, bookkeeping);
    } catch (e) {
        if (e instanceof StructuredLlmParseError) {
            const message = 'Bookkeeping JSON could not be parsed after retry — this turn was not saved.';
            dndError(gameId, 'bookkeeping_parse_failed', { threadId, ...structuredParseErrorDetail(e) });
            host.broadcastToThread(gameId, threadId, { type: 'dmNarrativeError', message }, game);
            throw e;
        }
        const message =
            e instanceof Error ? e.message : 'Bookkeeping failed — character sheet was not updated';
        dndError(gameId, 'bookkeeping_failed', {
            ms: Date.now() - bookkeepingStarted,
            error: message,
            threadId,
            ...structuredParseErrorDetail(e)
        });
        host.broadcastToThread(gameId, threadId, { type: 'bookkeepingError', message }, game);
    }
}
