import { buildRagQueryBias } from '@dnd/game-core/scenario/objectiveProgress';
import { buildWwikRagQuery } from '@dnd/game-core/dice/wwikRoll';
import { bumpLastUpdateAt } from '@dnd/game-core/game/gameVersion';
import { isBlueprintMode } from '@dnd/game-core/level/levelState';
import { selectEventsForPrompt } from '@dnd/game-core/event/eventLogVisibility';
import { applyStructuredMovementPhase } from '@dnd/game-core/turn/server/applyStructuredServerBeat';
import {
    appendTheaterBatch,
    buildTheaterRollBatch,
    bumpTheaterRoundForThread,
    resetTheaterRoundForThread,
    resolvedRollsIncludeCombat
} from '@dnd/game-core/dice/theaterRolls';
import { prepareBlueprintLevelTransitions } from '../blueprintLevelLifecycle';
import { saveGameWithRetry } from '../gameStateClient';
import { dndLog, dndWarn } from '../dndLog';
import type { BeatPlanReady, DmTurnCtx, MovementPhaseResult } from './types';

export async function runMovementPhase(
    ctx: DmTurnCtx,
    beat: BeatPlanReady
): Promise<MovementPhaseResult> {
    const {
        gameId,
        host,
        game,
        userBatch,
        presentSlots,
        oocOnlyBeat,
        oocKnowledgeBeat,
        historyThreadIds,
        scenario,
        provider,
        ragService,
        hpAtTurnStart
    } = ctx;
    const threadId = ctx.threadId;

    const movementApply = await applyStructuredMovementPhase({
        game,
        beatPlan: beat.beatPlan,
        userBatch,
        presentSlots,
        oocOnlyBeat,
        oocKnowledgeBeat,
        hpAtTurnStart,
        beforeEarlyMovementApply: async (validatedMovement) => {
            if (
                scenario &&
                isBlueprintMode(game) &&
                validatedMovement.status === 'accepted' &&
                validatedMovement.mapUpdate.levelTransition
            ) {
                await prepareBlueprintLevelTransitions(
                    game,
                    scenario,
                    provider,
                    validatedMovement.mapUpdate.levelTransition as Parameters<
                        typeof prepareBlueprintLevelTransitions
                    >[3]
                );
            }
        }
    });

    const {
        beatPlan,
        resolvedRolls,
        movementResolution,
        validatedMovement,
        movementAlreadyApplied,
        earlyPcDamageSheetIds,
        doorsAppliedAtMovement
    } = movementApply;

    if (!oocOnlyBeat || oocKnowledgeBeat) {
        if (resolvedRolls.length > 0 && resolvedRollsIncludeCombat(resolvedRolls)) {
            const bumped = bumpTheaterRoundForThread(game.dnd.rollTheater, threadId);
            game.dnd.rollTheater = bumped.state;
        } else {
            game.dnd.rollTheater = resetTheaterRoundForThread(game.dnd.rollTheater, threadId);
        }
    }

    if (resolvedRolls.length > 0) {
        dndLog(gameId, 'rolls_resolved', { count: resolvedRolls.length, threadId });
        const combatRound = resolvedRollsIncludeCombat(resolvedRolls);
        const round = combatRound
            ? (game.dnd.rollTheater?.roundByThread?.[threadId] ??
              (game.dnd.rollTheater?.batches.filter((b) => b.threadId === threadId).length ?? 0) +
                  1)
            : undefined;
        const batch = buildTheaterRollBatch(
            beatPlan.rolls,
            resolvedRolls,
            game.dnd.sheets,
            threadId,
            Date.now(),
            round
        );
        game.dnd.rollTheater = appendTheaterBatch(game.dnd.rollTheater, batch);
        host.broadcastToThread(
            gameId,
            threadId,
            { type: 'rollsResolved', threadId, batch },
            game
        );
        host.broadcastGameUpdate(gameId, game, {
            type: 'gameUpdate',
            gameState: game,
            timestamp: Date.now()
        });
    } else if (!oocOnlyBeat && !oocKnowledgeBeat) {
        host.broadcastGameUpdate(gameId, game, {
            type: 'gameUpdate',
            gameState: game,
            timestamp: Date.now()
        });
    }
    if (earlyPcDamageSheetIds.length > 0) {
        dndLog(gameId, 'pc_damage_applied_early', { sheetIds: earlyPcDamageSheetIds, threadId });
        bumpLastUpdateAt(game);
        try {
            await saveGameWithRetry(host.env, game);
            host.rememberGame(game);
            host.broadcastGameUpdate(gameId, game, {
                type: 'gameUpdate',
                gameState: game,
                timestamp: Date.now()
            });
        } catch (e) {
            dndWarn(gameId, 'pc_damage_early_save_failed', {
                error: e instanceof Error ? e.message : String(e),
                threadId
            });
        }
    }
    if (doorsAppliedAtMovement) {
        dndLog(gameId, 'door_states_applied_from_beat_plan', {
            threadId,
            count: beatPlan.doorStates?.length ?? 0,
            phase: 'movement'
        });
        bumpLastUpdateAt(game);
        try {
            await saveGameWithRetry(host.env, game);
            host.rememberGame(game);
            host.broadcastGameUpdate(gameId, game, {
                type: 'gameUpdate',
                gameState: game,
                timestamp: Date.now()
            });
        } catch (e) {
            dndWarn(gameId, 'door_states_beat_plan_save_failed', {
                error: e instanceof Error ? e.message : String(e),
                threadId
            });
        }
    }

    if (movementResolution.source === 'clientMovementIntent') {
        dndLog(gameId, 'movement_client_intent', {
            status: validatedMovement.status,
            threadId,
            ...(validatedMovement.status === 'accepted'
                ? { toRoomId: validatedMovement.toRoomId }
                : validatedMovement.status === 'rejected'
                  ? { reason: validatedMovement.reason }
                  : {})
        });
    } else if (movementResolution.mapMovementBlockedByCombat) {
        dndWarn(gameId, 'movement_blocked_active_combat', { threadId });
        host.broadcastToThread(
            gameId,
            threadId,
            {
                type: 'sessionWorkerWarning',
                message:
                    'Combat is active — map travel is locked. Type a flee or retreat action in chat (e.g. "run east to the fungus grove") to leave the fight.'
            },
            game
        );
    } else if (movementResolution.clientIntentIgnored) {
        dndWarn(gameId, 'movement_client_intent_ignored', {
            status: validatedMovement.status,
            threadId
        });
        host.broadcastToThread(
            gameId,
            threadId,
            {
                type: 'sessionWorkerWarning',
                message:
                    'Map movement intent was ignored — beat plan did not resolve travel. Use map compass/exit buttons and ensure the beat plan copies CLIENT MAP MOVEMENT.'
            },
            game
        );
    } else if (
        validatedMovement.status === 'none' &&
        !movementResolution.mapMovementBlockedByCombat &&
        !oocOnlyBeat &&
        !oocKnowledgeBeat
    ) {
        dndLog(gameId, 'movement_beat_plan_missing', {
            threadId
        });
        host.broadcastToThread(
            gameId,
            threadId,
            {
                type: 'sessionWorkerWarning',
                message:
                    'No movement in beat plan this beat. Use map compass or level-transition buttons (structured movementIntent), or ensure the beat plan emits movement JSON — typed directions alone do not move the party.'
            },
            game
        );
    }

    const ragBias = buildRagQueryBias(scenario, game.dnd.objectiveProgress);
    const queryText = oocKnowledgeBeat
        ? buildWwikRagQuery({ userBatch, game, ragBias })
        : [
              ...selectEventsForPrompt(game.dnd.log, historyThreadIds)
                  .slice(-3)
                  .map((e) => e.text),
              ...userBatch.map((m) => m.text),
              ragBias
          ]
              .filter(Boolean)
              .join(' ');
    dndLog(gameId, 'rag_query_start', { queryChars: queryText.length, threadId });
    const ragStarted = Date.now();

    if (validatedMovement.status === 'rejected') {
        const playerText = userBatch
            .filter((m) => m.authorSlot !== 'DM')
            .map((m) => m.text)
            .join('\n');
        dndWarn(gameId, 'movement_blocked', {
            reason: validatedMovement.reason,
            direction: validatedMovement.direction,
            threadId
        });
        host.broadcastToThread(
            gameId,
            threadId,
            {
                type: 'movementBlocked',
                message: validatedMovement.message,
                text: playerText
            },
            game
        );
    } else if (movementAlreadyApplied) {
        bumpLastUpdateAt(game);
        try {
            await saveGameWithRetry(host.env, game);
            host.rememberGame(game);
        } catch (e) {
            dndWarn(gameId, 'movement_save_failed', {
                error: e instanceof Error ? e.message : String(e),
                threadId
            });
        }
        host.broadcastGameUpdate(gameId, game, {
            type: 'gameUpdate',
            gameState: game,
            timestamp: Date.now()
        });
        dndLog(gameId, 'movement_applied_early', {
            toRoomId:
                validatedMovement.status === 'accepted' ? validatedMovement.toRoomId : undefined,
            levelTransition:
                validatedMovement.status === 'accepted'
                    ? validatedMovement.mapUpdate.levelTransition?.toLevelId
                    : undefined,
            threadId
        });
    }

    const lorePackId = scenario?.lorePackId ?? '';
    const loreTopK = oocKnowledgeBeat ? 5 : 3;
    const [rules, lore] = await Promise.all([
        oocKnowledgeBeat ? Promise.resolve([]) : ragService.queryRules(queryText),
        ragService.queryLore(queryText, { lorePackId, topK: loreTopK })
    ]);
    dndLog(gameId, 'rag_query_done', {
        ms: Date.now() - ragStarted,
        ruleSnippets: rules.length,
        loreSnippets: lore.length,
        threadId
    });
    return {
        beatPlan,
        movementResolution,
        validatedMovement,
        movementAlreadyApplied,
        resolvedRolls,
        rules,
        lore
    };
}
