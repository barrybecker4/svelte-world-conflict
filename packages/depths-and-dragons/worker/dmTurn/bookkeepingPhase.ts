import { parseBookkeepingDiff } from '../../src/lib/game/bookkeeping/bookkeeping';
import { enforceBookkeepingPolicy } from '../../src/lib/game/bookkeeping/bookkeepingPolicy';
import { isBlueprintMode } from '../../src/lib/game/level/levelState';
import {
    appendXpAwardEvent,
    applyXpAndLevelUps,
    captureAwardSnapshot,
    computeAutoXpAwards
} from '../../src/lib/game/sheet/autoXpAward';
import { appendLevelUpNarrative } from '../../src/lib/game/sheet/levelUpNarrative';
import { levelUpSheetFromXp, type LevelUpChange } from '../../src/lib/game/sheet/levelAdvancement';
import { resolveSheetKey } from '../../src/lib/game/sheet/sheetKeys';
import { applyBookkeepingDiff, pickOocAllowedMapUpdate } from '../../src/lib/game/sheet/sheetUpdates';
import { shouldCompressLogForThread } from '../../src/lib/game/event/compressedLog';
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
import { resolveDifficulty } from '../../src/lib/game/difficulty';
import { mergePcDamageIntoBookkeepingDiff } from '../../src/lib/game/sheet/pcDamageSync';
import { mergeTpkObjectiveIfNeeded } from '../../src/lib/game/scenario/tpkPolicy';
import { movementIntentFromBatch, mergeClientMovementIntoBeatPlan } from '../../src/lib/game/turn/clientMovementIntent';
import { prepareBlueprintLevelTransitions } from '../blueprintLevelLifecycle';
import { compressThreadLog } from '../compressThreadLog';
import { dndLog, dndWarn, dndError } from '../dndLog';
import { mergeCombatDefeatsIntoBookkeepingDiff } from '../../src/lib/game/sheet/combatDefeatSync';
import type { DmTurnState } from './types';

export async function runBookkeepingPhase(state: DmTurnState): Promise<void> {
    const {
        gameId,
        host,
        game,
        userBatch,
        threadId,
        provider,
        narrative,
        beatPlan,
        partyResult,
        validatedMovement,
        movementAlreadyApplied,
        oocOnlyBeat,
        scenario,
        resolvedRolls,
        presentSlots,
        movementResolution
    } = state;

    const playerTurnsForObjectives = formatPlayerTurnsForBookkeeping(userBatch, game.dnd.sheets);
    dndLog(gameId, 'bookkeeping_start', { threadId });
    const bookkeepingStarted = Date.now();
    try {
        const difficulty = resolveDifficulty(game.dnd);
        const bookkeepingSystem = buildBookkeepingSystem({
            oocOnlyBeat,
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
        let diff = await provider.generateStructured({
            system: bookkeepingSystem,
            user: bookkeepingUser,
            schemaHint,
            parse: parseBookkeepingDiff
        });
        if (!diff) {
            diff = { deltas: [], events: [] };
        }

        const anchorSlot = presentSlots[0];
        let validationWarnings = validateBookkeepingDiff(narrative, diff, {
            sheets: game.dnd.sheets,
            beatPlan: mergeClientMovementIntoBeatPlan(beatPlan, userBatch),
            game,
            anchorSlot,
            clientMovementIntent: movementIntentFromBatch(userBatch),
            movementSource: movementResolution.source,
            regroupAlreadyApplied: partyResult.regrouped,
            partyGroupCount: game.dnd.party?.groups.length ?? 1,
            difficulty,
            resolvedRolls,
            oocOnlyBeat,
            playerTurns: playerTurnsForObjectives
        });
        const doorWarnings = validationWarnings.filter((w) =>
            w.code.startsWith('door_state')
        );
        const defeatWarnings = validationWarnings.filter((w) =>
            w.code.startsWith('defeated_entities')
        );
        const objectiveWarnings = validationWarnings.filter((w) =>
            w.code.startsWith('ooc_objective')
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
            });
            if (corrected) diff = corrected;
            validationWarnings = validateBookkeepingDiff(narrative, diff, {
                sheets: game.dnd.sheets,
                beatPlan: mergeClientMovementIntoBeatPlan(beatPlan, userBatch),
                game,
                anchorSlot,
                clientMovementIntent: movementIntentFromBatch(userBatch),
                movementSource: movementResolution.source,
                regroupAlreadyApplied: partyResult.regrouped,
                partyGroupCount: game.dnd.party?.groups.length ?? 1,
                difficulty,
                resolvedRolls,
                oocOnlyBeat,
                playerTurns: playerTurnsForObjectives
            });
        }

        const playerTurns = playerTurnsForObjectives;
        const { diff: policyDiff, stats: policyStats } = enforceBookkeepingPolicy(
            diff,
            game,
            beatPlan,
            {
                oocOnlyBeat,
                userBatch,
                anchorSlot,
                resolvedRolls,
                narrative,
                playerTurns: playerTurnsForObjectives
            }
        );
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
        if (policyStats.mergedOocObjectiveReveals > 0) {
            dndLog(gameId, 'ooc_objective_reveal_merged', {
                ids: policyDiff.objectiveUpdate?.objectiveRevealIds,
                threadId
            });
        }
        if (policyStats.strippedUnauthorizedDefeats > 0) {
            dndWarn(gameId, 'unauthorized_defeats_stripped', {
                removed: policyStats.strippedUnauthorizedDefeats,
                threadId
            });
        }
        let appliedDiff = oocOnlyBeat
            ? {
                  ...policyDiff,
                  mapUpdate: pickOocAllowedMapUpdate(policyDiff.mapUpdate),
                  visualEntities: undefined
              }
            : policyDiff;
        const combatDefeatMerge = mergeCombatDefeatsIntoBookkeepingDiff(
            appliedDiff,
            game,
            beatPlan,
            resolvedRolls,
            threadId,
            { oocOnlyBeat }
        );
        appliedDiff = combatDefeatMerge.diff;
        if (combatDefeatMerge.entityIds.length > 0) {
            dndLog(gameId, 'combat_defeat_sync', {
                entityIds: combatDefeatMerge.entityIds,
                threadId
            });
        }
        const pcDamageMerge = mergePcDamageIntoBookkeepingDiff(
            appliedDiff,
            game,
            beatPlan,
            resolvedRolls,
            { difficulty }
        );
        appliedDiff = pcDamageMerge.diff;
        if (pcDamageMerge.appliedSheetIds.length > 0) {
            dndLog(gameId, 'pc_damage_sync', {
                sheetIds: pcDamageMerge.appliedSheetIds,
                threadId
            });
        }
        appliedDiff = mergeTpkObjectiveIfNeeded(appliedDiff, game, scenario, { difficulty });
        const validationCtx = {
            sheets: game.dnd.sheets,
            beatPlan: mergeClientMovementIntoBeatPlan(beatPlan, userBatch),
            game,
            anchorSlot,
            clientMovementIntent: movementIntentFromBatch(userBatch),
            movementSource: movementResolution.source,
            regroupAlreadyApplied: partyResult.regrouped,
            partyGroupCount: game.dnd.party?.groups.length ?? 1,
            difficulty,
            resolvedRolls,
            oocOnlyBeat,
            playerTurns: playerTurnsForObjectives
        };
        const warningsAfterPolicy = validateBookkeepingDiff(narrative, policyDiff, validationCtx);
        const warningsAfterMerge = validateBookkeepingDiff(narrative, appliedDiff, validationCtx);
        const warningsToBroadcast = validationWarnings.filter((w) => {
            if (w.code.startsWith('door_state')) {
                return warningsAfterPolicy.some((remaining) => remaining.code === w.code);
            }
            if (w.code.startsWith('defeated_entities')) {
                return warningsAfterMerge.some((remaining) => remaining.code === w.code);
            }
            if (w.code.startsWith('ooc_objective')) {
                return warningsAfterPolicy.some((remaining) => remaining.code === w.code);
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
        const validatedLevelTransition =
            validatedMovement.status === 'accepted'
                ? validatedMovement.mapUpdate.levelTransition
                : undefined;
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
                appliedDiff = {
                    ...appliedDiff,
                    mapUpdate: appliedDiff.mapUpdate
                        ? { ...appliedDiff.mapUpdate, levelTransition: undefined }
                        : undefined
                };
            }
        }
        const awardSnapshot = captureAwardSnapshot(game);
        const bookkeepingNow = Date.now();
        const visualRegistryBefore = game.dnd.visualRegistry
            ? { ...game.dnd.visualRegistry }
            : undefined;
        applyBookkeepingDiff(game, appliedDiff, bookkeepingNow, threadId, {
            narrative,
            playerTurns,
            oocOnlyBeat,
            validatedMovement,
            movementAlreadyApplied,
            beatPlan,
            userBatch
        });
        const invalidatedRefIds = collectInvalidatedEntityReferenceIds(
            visualRegistryBefore,
            game.dnd.visualRegistry
        );
        if (invalidatedRefIds.length > 0) {
            void deleteEntityReferenceImages(host.env, gameId, invalidatedRefIds);
        }
        const autoAwards = computeAutoXpAwards(game, awardSnapshot, {
            threadId,
            diff: appliedDiff,
            scenario
        });
        const { levelUps, awardedKeys, totalXpBySheet } = applyXpAndLevelUps(game, autoAwards);
        const deltaLevelUps: LevelUpChange[] = [];
        for (const delta of appliedDiff.deltas) {
            if (delta.xpAdd === undefined && delta.xp === undefined) continue;
            const sheetKey =
                resolveSheetKey(game.dnd.sheets, delta.sheetId) ?? String(delta.sheetId);
            const sheet = game.dnd.sheets[sheetKey];
            if (!sheet) continue;
            const change = levelUpSheetFromXp(sheet);
            if (change) deltaLevelUps.push(change);
        }
        const allLevelUps = [...levelUps, ...deltaLevelUps];
        if (awardedKeys.length > 0) {
            dndLog(gameId, 'auto_xp_awarded', {
                keys: awardedKeys,
                perSheet: totalXpBySheet,
                threadId
            });
            appendXpAwardEvent(game, autoAwards, bookkeepingNow, threadId);
        }
        const levelUpMsg = appendLevelUpNarrative(game, threadId, allLevelUps);
        if (levelUpMsg) {
            host.broadcastToThread(
                gameId,
                threadId,
                { type: 'dmNarrativeEnd', message: levelUpMsg },
                game
            );
            dndLog(gameId, 'level_up_narrative', {
                count: allLevelUps.length,
                threadId
            });
        }
        const policyStripped =
            policyStats.strippedSpellSlotUses > 0 ||
            policyStats.strippedPartyRegroup ||
            policyStats.strippedBlueprintMovement ||
            policyStats.sanitizedObjective ||
            policyStats.mergedOocObjectiveReveals > 0 ||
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
                          oocObjectiveReveals: policyStats.mergedOocObjectiveReveals,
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
            threadId
        });
        host.broadcastToThread(gameId, threadId, { type: 'bookkeepingError', message }, game);
    }
}
