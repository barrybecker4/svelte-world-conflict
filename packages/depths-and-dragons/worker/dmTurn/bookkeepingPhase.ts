import { parseBookkeepingDiff, type BookkeepingDiff } from '@dnd/game-core/bookkeeping/schema';
import { applySheetSyncToBookkeepingDiff } from '@dnd/game-core/bookkeeping/sync/sheetSync';
import { extractSheetSync } from '../sheetSync/extractSheetSync';
import { isBlueprintMode } from '@dnd/game-core/level/levelState';
import { appendLevelUpNarrative, pendingLevelUpEventPayload } from '@dnd/game-core/sheet/progression/levelUpNarrative';
import { shouldCompressLogForThread } from '@dnd/game-core/event/compressedLog';
import {
    collectInvalidatedEntityReferenceIds,
    deleteEntityReferenceImages
} from '../image/entityReferenceImage';
import { formatPlayerTurnsForBookkeeping } from '../formatChatForLlm';
import {
    buildBookkeepingSystem,
    buildBookkeepingSchemaHint,
    buildBookkeepingUserFromBatch
} from '../prompts';
import { validateBookkeepingDiff, formatBookkeepingCorrectionBlock } from '../bookkeepingValidation';
import { resolveDifficulty } from '@dnd/game-core/game/difficulty';
import { movementIntentFromBatch, mergeClientMovementIntoBeatPlan } from '@dnd/game-core/turn/plan/clientMovementIntent';
import { prepareBlueprintLevelTransitions } from '../blueprintLevelLifecycle';
import { compressThreadLog } from '../compressThreadLog';
import { dndLog, dndWarn, dndError } from '../dndLog';
import { applyStructuredBookkeepingPhase } from '@dnd/game-core/turn/server/applyStructuredServerBeat';
import { generateBookkeepingDiffWithRetry } from './generateBookkeepingDiff';
import { structuredParseErrorDetail } from '../llm/structuredLlmDebug';
import type {
    BeatPlanReady,
    DmTurnCtx,
    MovementPhaseResult,
    NarrativePhaseResult
} from './types';

export async function runBookkeepingPhase(
    ctx: DmTurnCtx,
    beat: BeatPlanReady,
    movement: MovementPhaseResult,
    narrativeResult: NarrativePhaseResult
): Promise<void> {
    const {
        gameId,
        host,
        game,
        userBatch,
        threadId,
        provider,
        oocOnlyBeat,
        oocKnowledgeBeat,
        scenario,
        presentSlots
    } = ctx;
    const { narrative } = narrativeResult;
    const {
        beatPlan,
        validatedMovement,
        movementAlreadyApplied,
        resolvedRolls,
        movementResolution
    } = movement;
    const { partyResult } = beat;

    const playerTurnsForObjectives = formatPlayerTurnsForBookkeeping(userBatch, game.dnd.sheets);
    dndLog(gameId, 'bookkeeping_start', { threadId });
    const bookkeepingStarted = Date.now();
    try {
        const difficulty = resolveDifficulty(game.dnd);
        const bookkeepingSystem = buildBookkeepingSystem({
            oocOnlyBeat,
            oocKnowledgeBeat,
            blueprintMode: isBlueprintMode(game),
            difficulty
        });
        const bookkeepingUser = buildBookkeepingUserFromBatch(
            narrative,
            userBatch,
            game,
            beatPlan
        );
        const schemaHint = buildBookkeepingSchemaHint({ difficulty });
        const bookkeepingRequest = {
            system: bookkeepingSystem,
            user: bookkeepingUser,
            schemaHint
        };
        let { diff, parseFailed } = await generateBookkeepingDiffWithRetry(
            gameId,
            threadId,
            provider,
            bookkeepingRequest
        );
        if (parseFailed) {
            host.broadcastToThread(
                gameId,
                threadId,
                {
                    type: 'sessionWorkerWarning',
                    message:
                        'Bookkeeping JSON could not be parsed after retry — map/combat from this beat still apply, but sheet and objective updates may be missing.'
                },
                game
            );
        }

        const anchorSlot = presentSlots[0];
        let validationWarnings = validateBookkeepingDiff(narrative, diff, {
            sheets: game.dnd.sheets,
            beatPlan: mergeClientMovementIntoBeatPlan(beatPlan, userBatch, game, anchorSlot),
            game,
            anchorSlot,
            clientMovementIntent: movementIntentFromBatch(userBatch, game, anchorSlot),
            movementSource: movementResolution.source,
            regroupAlreadyApplied: partyResult.regrouped,
            partyGroupCount: game.dnd.party?.groups.length ?? 1,
            difficulty,
            resolvedRolls,
            oocOnlyBeat,
            skipSheetDeltaChecks: true
        });
        const doorWarnings = validationWarnings.filter((w) =>
            w.code.startsWith('door_state')
        );
        const defeatWarnings = validationWarnings.filter((w) =>
            w.code.startsWith('defeated_entities')
        );
        const objectiveWarnings = validationWarnings.filter((w) =>
            w.code.startsWith('objectives_complete')
        );
        const correctionWarnings = [...doorWarnings, ...defeatWarnings, ...objectiveWarnings];
        if (correctionWarnings.length > 0) {
            dndWarn(gameId, 'bookkeeping_validation', {
                codes: correctionWarnings.map((w) => w.code),
                threadId,
                attempt: 0
            });
            const corrected = await provider.generateStructured({
                system: bookkeepingSystem,
                user: bookkeepingUser + formatBookkeepingCorrectionBlock(correctionWarnings),
                schemaHint,
                parse: parseBookkeepingDiff
            }).catch((e) => {
                dndWarn(gameId, 'bookkeeping_correction_parse_failed', {
                    threadId,
                    ...structuredParseErrorDetail(e)
                });
                return null;
            });
            if (corrected) diff = corrected;
            validationWarnings = validateBookkeepingDiff(narrative, diff, {
                sheets: game.dnd.sheets,
                beatPlan: mergeClientMovementIntoBeatPlan(beatPlan, userBatch, game, anchorSlot),
                game,
                anchorSlot,
                clientMovementIntent: movementIntentFromBatch(userBatch, game, anchorSlot),
                movementSource: movementResolution.source,
                regroupAlreadyApplied: partyResult.regrouped,
                partyGroupCount: game.dnd.party?.groups.length ?? 1,
                difficulty,
                resolvedRolls,
                oocOnlyBeat,
                skipSheetDeltaChecks: true
            });
        }

        let sheetSync: Pick<BookkeepingDiff, 'deltas'> = { deltas: [] };
        try {
            sheetSync = await extractSheetSync(
                gameId,
                provider,
                narrative,
                userBatch,
                game,
                presentSlots,
                { oocOnlyBeat, oocKnowledgeBeat, beatPlan, threadId }
            );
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
        diff = applySheetSyncToBookkeepingDiff(diff, sheetSync);

        const playerTurns = playerTurnsForObjectives;
        const validatedLevelTransition =
            validatedMovement.status === 'accepted'
                ? validatedMovement.mapUpdate.levelTransition
                : undefined;

        const visualRegistryBefore = game.dnd.visualRegistry
            ? { ...game.dnd.visualRegistry }
            : undefined;

        const bookkeeping = await applyStructuredBookkeepingPhase({
            game,
            diff,
            beatPlan,
            userBatch,
            presentSlots,
            threadId,
            oocOnlyBeat,
            narrative,
            playerTurns,
            validatedMovement,
            movementAlreadyApplied,
            resolvedRolls,
            partyRegrouped: partyResult.regrouped,
            hpAtTurnStart: ctx.hpAtTurnStart,
            scenario,
            beforeApply: async (appliedDiff) => {
                const bookkeepingLevelTransition = appliedDiff.mapUpdate?.levelTransition;
                const levelTransitionForPrep =
                    validatedLevelTransition ?? bookkeepingLevelTransition;
                if (scenario && isBlueprintMode(game) && levelTransitionForPrep) {
                    await prepareBlueprintLevelTransitions(
                        game,
                        scenario,
                        provider,
                        levelTransitionForPrep as Parameters<
                            typeof prepareBlueprintLevelTransitions
                        >[3]
                    );
                    if (bookkeepingLevelTransition && !validatedLevelTransition) {
                        return {
                            ...appliedDiff,
                            mapUpdate: appliedDiff.mapUpdate
                                ? {
                                      ...appliedDiff.mapUpdate,
                                      levelTransition: undefined
                                  }
                                : undefined
                        };
                    }
                }
            }
        });

        const { appliedDiff, policyStats } = bookkeeping;
        if (policyStats.strippedSpellSlotUses > 0) {
            dndWarn(gameId, 'spell_slot_use_stripped', {
                removed: policyStats.strippedSpellSlotUses,
                threadId
            });
        }
        if (policyStats.mergedBeatPlanSpellSlotUses > 0) {
            dndLog(gameId, 'spell_slot_use_merged_from_beat_plan', {
                merged: policyStats.mergedBeatPlanSpellSlotUses,
                threadId
            });
        }
        if (policyStats.strippedPartyRegroup) {
            dndWarn(gameId, 'party_regroup_stripped', { threadId });
        }
        if (policyStats.strippedBlueprintMovement) {
            dndWarn(gameId, 'blueprint_movement_stripped', { threadId });
        }
        if (policyStats.strippedUnauthorizedDefeats > 0) {
            dndWarn(gameId, 'unauthorized_defeats_stripped', {
                removed: policyStats.strippedUnauthorizedDefeats,
                threadId
            });
        }
        if (bookkeeping.combatDefeatEntityIds.length > 0) {
            dndLog(gameId, 'combat_defeat_sync', {
                entityIds: bookkeeping.combatDefeatEntityIds,
                threadId
            });
        }
        if (bookkeeping.pcDamageSheetIds.length > 0) {
            dndLog(gameId, 'pc_damage_sync', {
                sheetIds: bookkeeping.pcDamageSheetIds,
                threadId
            });
        }

        const validationCtx = {
            sheets: game.dnd.sheets,
            beatPlan: mergeClientMovementIntoBeatPlan(beatPlan, userBatch, game, anchorSlot),
            game,
            anchorSlot,
            clientMovementIntent: movementIntentFromBatch(userBatch, game, anchorSlot),
            movementSource: movementResolution.source,
            regroupAlreadyApplied: partyResult.regrouped,
            partyGroupCount: game.dnd.party?.groups.length ?? 1,
            difficulty,
            resolvedRolls,
            oocOnlyBeat
        };
        const policyDiff = appliedDiff;
        const warningsAfterPolicy = validateBookkeepingDiff(narrative, policyDiff, validationCtx);
        const warningsAfterMerge = validateBookkeepingDiff(narrative, appliedDiff, validationCtx);
        const warningsToBroadcast = validationWarnings.filter((w) => {
            if (w.code.startsWith('door_state')) {
                return warningsAfterPolicy.some((remaining) => remaining.code === w.code);
            }
            if (w.code.startsWith('defeated_entities')) {
                return warningsAfterMerge.some((remaining) => remaining.code === w.code);
            }
            if (w.code === 'pc_damage_roll_no_hp_delta') {
                return warningsAfterMerge.some((remaining) => remaining.code === w.code);
            }
            return true;
        });
        for (const w of warningsToBroadcast) {
            dndWarn(gameId, 'bookkeeping_validation', { code: w.code, message: w.message });
            host.broadcastToThread(
                gameId,
                threadId,
                { type: 'sessionWorkerWarning', message: `Sheet sync warning: ${w.message}` },
                game
            );
        }

        const invalidatedRefIds = collectInvalidatedEntityReferenceIds(
            visualRegistryBefore,
            game.dnd.visualRegistry
        );
        if (invalidatedRefIds.length > 0) {
            void deleteEntityReferenceImages(host.env, gameId, invalidatedRefIds);
        }

        if (bookkeeping.awardedKeys.length > 0) {
            dndLog(gameId, 'auto_xp_awarded', {
                keys: bookkeeping.awardedKeys,
                threadId
            });
        }
        const levelUpMsg = appendLevelUpNarrative(game, threadId, bookkeeping.levelUps);
        if (levelUpMsg) {
            host.broadcastToThread(
                gameId,
                threadId,
                { type: 'dmNarrativeEnd', message: levelUpMsg },
                game
            );
            dndLog(gameId, 'level_up_narrative', {
                count: bookkeeping.levelUps.length,
                threadId
            });
        }
        for (const preview of bookkeeping.levelUps) {
            const pending = game.dnd.pendingLevelUps?.[preview.sheetId];
            if (!pending) continue;
            host.broadcastToThread(
                gameId,
                threadId,
                {
                    type: 'levelUpPending',
                    ...pendingLevelUpEventPayload(preview.sheetId, pending, preview)
                },
                game
            );
        }
        const policyStripped =
            policyStats.strippedSpellSlotUses > 0 ||
            policyStats.strippedPartyRegroup ||
            policyStats.strippedBlueprintMovement ||
            policyStats.sanitizedObjective ||
            policyStats.strippedUnauthorizedDefeats > 0;
        dndLog(gameId, 'bookkeeping_done', {
            ms: Date.now() - bookkeepingStarted,
            deltas: appliedDiff.deltas.length,
            events: appliedDiff.events.length,
            threadId,
            ...(policyStripped
                ? {
                      policyStripped: {
                          spellSlotUses: policyStats.strippedSpellSlotUses,
                          partyRegroup: policyStats.strippedPartyRegroup,
                          blueprintMovement: policyStats.strippedBlueprintMovement,
                          objective: policyStats.sanitizedObjective,
                          unauthorizedDefeats: policyStats.strippedUnauthorizedDefeats
                      }
                  }
                : {})
        });
        if (diff.compressNow || shouldCompressLogForThread(game.dnd.log, threadId)) {
            await compressThreadLog(
                gameId,
                game,
                provider,
                narrative,
                threadId,
                (gid, msg) => host.broadcastToGame(gid, msg)
            );
        }
    } catch (e) {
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
