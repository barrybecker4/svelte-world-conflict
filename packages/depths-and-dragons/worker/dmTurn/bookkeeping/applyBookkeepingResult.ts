import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import { appendLevelUpNarrative, pendingLevelUpEventPayload } from '@dnd/game-core/sheet/progression/levelUpNarrative';
import { shouldCompressLogForThread } from '@dnd/game-core/event/compressedLog';
import { collectInvalidatedEntityReferenceIds, deleteEntityReferenceImages } from '../../image/entityReferenceImage';
import { validateBookkeepingDiff } from '../../validation/validateBookkeepingDiff';
import {
    mergeClientMovementIntoBeatPlan,
    movementIntentFromBatch
} from '@dnd/game-core/turn/plan/clientMovementIntent';
import { compressThreadLog } from '../../compressThreadLog';
import { dndLog, dndWarn } from '../../dndLog';
import type { BookkeepingValidationWarning } from '../../validation/types';
import type { DmTurnHost } from '../types';
import type { LLMProvider } from '../../llm';

type ApplyBroadcastInput = {
    host: DmTurnHost;
    gameId: string;
    threadId: string;
    game: GameRecord;
    narrative: string;
    userBatch: ChatMessage[];
    beatPlan: Parameters<typeof mergeClientMovementIntoBeatPlan>[0];
    anchorSlot: number | undefined;
    movementSource: Parameters<typeof validateBookkeepingDiff>[2]['movementSource'];
    regroupAlreadyApplied: boolean;
    partyGroupCount: number;
    difficulty: Parameters<typeof validateBookkeepingDiff>[2]['difficulty'];
    resolvedRolls: Parameters<typeof validateBookkeepingDiff>[2]['resolvedRolls'];
    oocOnlyBeat: boolean;
    validationWarnings: BookkeepingValidationWarning[];
    provider: LLMProvider;
    bookkeeping: Awaited<
        ReturnType<
            typeof import('@dnd/game-core/turn/server/applyStructuredServerBeat').applyStructuredBookkeepingPhase
        >
    >;
    diffCompressNow: boolean | undefined;
};

export async function applyBookkeepingResult(input: ApplyBroadcastInput): Promise<void> {
    const { host, gameId, threadId, game, bookkeeping } = input;
    const { appliedDiff, policyStats } = bookkeeping;

    const validationCtx = {
        sheets: game.dnd.sheets,
        beatPlan: mergeClientMovementIntoBeatPlan(input.beatPlan, input.userBatch, game, input.anchorSlot),
        game,
        anchorSlot: input.anchorSlot,
        clientMovementIntent: movementIntentFromBatch(input.userBatch, game, input.anchorSlot),
        movementSource: input.movementSource,
        regroupAlreadyApplied: input.regroupAlreadyApplied,
        partyGroupCount: input.partyGroupCount,
        difficulty: input.difficulty,
        resolvedRolls: input.resolvedRolls,
        oocOnlyBeat: input.oocOnlyBeat
    };
    const warningsAfterApply = validateBookkeepingDiff(input.narrative, appliedDiff, validationCtx);
    const syncedDefeatIds = new Set(bookkeeping.combatDefeatEntityIds);
    const warningsToBroadcast = input.validationWarnings.filter(w => {
        if (w.code.startsWith('door_state')) {
            return warningsAfterApply.some(remaining => remaining.code === w.code);
        }
        if (w.code.startsWith('defeated_entities')) {
            const plannedId = /includes "([^"]+)"/.exec(w.message)?.[1];
            if (plannedId && syncedDefeatIds.has(plannedId)) return false;
            if (w.code === 'defeated_entities_missing_after_combat' && syncedDefeatIds.size > 0) return false;
            return warningsAfterApply.some(
                remaining => remaining.code === w.code && remaining.message === w.message
            );
        }
        if (w.code === 'pc_damage_roll_no_hp_delta') {
            return warningsAfterApply.some(remaining => remaining.code === w.code);
        }
        return true;
    });
    for (const w of warningsToBroadcast) {
        dndWarn(gameId, 'bookkeeping_validation', { code: w.code, message: w.message });
        host.broadcastToThread(
            gameId,
            threadId,
            { type: 'sessionWorkerWarning', message: `Bookkeeping warning: ${w.message}` },
            game
        );
    }

    if (policyStats.strippedSpellSlotUses > 0) {
        dndWarn(gameId, 'spell_slot_use_stripped', { removed: policyStats.strippedSpellSlotUses, threadId });
    }
    if (policyStats.mergedBeatPlanSpellSlotUses > 0) {
        dndLog(gameId, 'spell_slot_use_merged_from_beat_plan', {
            merged: policyStats.mergedBeatPlanSpellSlotUses,
            threadId
        });
    }
    if (policyStats.strippedPartyRegroup) dndWarn(gameId, 'party_regroup_stripped', { threadId });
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
        dndLog(gameId, 'combat_defeat_sync', { entityIds: bookkeeping.combatDefeatEntityIds, threadId });
    }
    if (bookkeeping.pcDamageSheetIds.length > 0) {
        dndLog(gameId, 'pc_damage_sync', { sheetIds: bookkeeping.pcDamageSheetIds, threadId });
    }
    if (bookkeeping.awardedKeys.length > 0) {
        dndLog(gameId, 'auto_xp_awarded', { keys: bookkeeping.awardedKeys, threadId });
    }

    const levelUpMsg = appendLevelUpNarrative(game, threadId, bookkeeping.levelUps);
    if (levelUpMsg) {
        host.broadcastToThread(gameId, threadId, { type: 'dmNarrativeEnd', message: levelUpMsg }, game);
        dndLog(gameId, 'level_up_narrative', { count: bookkeeping.levelUps.length, threadId });
    }
    for (const preview of bookkeeping.levelUps) {
        const pending = game.dnd.pendingLevelUps?.[preview.sheetId];
        if (!pending) continue;
        host.broadcastToThread(
            gameId,
            threadId,
            { type: 'levelUpPending', ...pendingLevelUpEventPayload(preview.sheetId, pending, preview) },
            game
        );
    }

    if (input.diffCompressNow || shouldCompressLogForThread(game.dnd.log, threadId)) {
        await compressThreadLog(gameId, game, input.provider, input.narrative, threadId, (gid, msg) =>
            host.broadcastToGame(gid, msg)
        );
    }
}

export function logBookkeepingDone(
    gameId: string,
    threadId: string,
    started: number,
    bookkeeping: ApplyBroadcastInput['bookkeeping']
): void {
    const { appliedDiff, policyStats } = bookkeeping;
    const policyStripped =
        policyStats.strippedSpellSlotUses > 0 ||
        policyStats.strippedPartyRegroup ||
        policyStats.strippedBlueprintMovement ||
        policyStats.sanitizedObjective ||
        policyStats.strippedUnauthorizedDefeats > 0;
    dndLog(gameId, 'bookkeeping_done', {
        ms: Date.now() - started,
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
}

export async function deleteInvalidatedRefs(
    host: DmTurnHost,
    gameId: string,
    before: Record<string, import('@dnd/game-core/types').VisualEntity> | undefined,
    after: Record<string, import('@dnd/game-core/types').VisualEntity> | undefined
): Promise<void> {
    const ids = collectInvalidatedEntityReferenceIds(before, after);
    if (ids.length > 0) void deleteEntityReferenceImages(host.env, gameId, ids);
}
