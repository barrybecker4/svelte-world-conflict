import { buildRagQueryBias } from '../../src/lib/game/scenario/objectiveProgress';
import { bumpLastUpdateAt } from '../../src/lib/game/gameVersion';
import { hasBlueprintMapUpdateContent } from '../../src/lib/game/level/applyBlueprintMapUpdate';
import { isBlueprintMode } from '../../src/lib/game/level/levelState';
import { hasMapUpdateContent } from '../../src/lib/game/map/explorationMap';
import { applyValidatedPlayerMovement } from '../../src/lib/game/sheet/sheetUpdates';
import { validateAndResolveMovement } from '../../src/lib/game/turn/applyPlayerBeatPlan';
import {
    applyDoorStatesFromBeatPlan,
    normalizeBeatPlanDoorStates
} from '../../src/lib/game/turn/applyDoorStatesFromBeatPlan';
import {
    checkRollsAllowDoorApply,
    mergeDoorStatesIntoBeatPlan,
    shouldDeferDoorApplyToMovementPhase
} from '../../src/lib/game/turn/doorStateSync';
import { selectEventsForPrompt } from '../../src/lib/game/event/eventLogVisibility';
import { createRng } from '../../src/lib/game/dice/dice';
import { applyPcDamageFromResolvedRolls } from '../../src/lib/game/sheet/pcDamageSync';
import { resolveRollsFromPlan } from '../../src/lib/game/turn/applyPlayerBeatPlan';
import { prepareBlueprintLevelTransitions } from '../blueprintLevelLifecycle';
import { queryRules } from '../rag/query';
import { queryLore } from '../rag/queryLore';
import { saveGameWithRetry } from '../gameStateClient';
import { dndLog, dndWarn } from '../dndLog';
import type { DmTurnState } from './types';

export async function runMovementPhase(state: DmTurnState): Promise<void> {
    const {
        gameId,
        host,
        game,
        userBatch,
        presentSlots,
        oocOnlyBeat,
        historyThreadIds,
        scenario,
        provider
    } = state;
    const threadId = state.threadId;
    const anchorSlot = presentSlots[0];
    let beatPlan = state.beatPlan;

    const resolvedRolls = oocOnlyBeat
        ? []
        : resolveRollsFromPlan(beatPlan, {
              sheets: game.dnd.sheets,
              rng: createRng()
          });
    if (resolvedRolls.length > 0) {
        dndLog(gameId, 'rolls_resolved', { count: resolvedRolls.length, threadId });
    }
    state.resolvedRolls = resolvedRolls;

    if (!oocOnlyBeat) {
        const damageApplied = applyPcDamageFromResolvedRolls(
            game,
            beatPlan,
            resolvedRolls,
            state.hpAtTurnStart
        );
        if (damageApplied.length > 0) {
            dndLog(gameId, 'pc_damage_applied_early', { sheetIds: damageApplied, threadId });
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
    }

    if (!oocOnlyBeat && anchorSlot != null) {
        const mergeResult = mergeDoorStatesIntoBeatPlan(
            game,
            beatPlan,
            anchorSlot,
            resolvedRolls
        );
        if (mergeResult.injected.length > 0) {
            dndLog(gameId, 'door_states_merged_from_checks', {
                threadId,
                count: mergeResult.injected.length,
                connections: mergeResult.injected.map((d) => `${d.from}|${d.to}`)
            });
            beatPlan = mergeResult.plan;
            state.beatPlan = beatPlan;
        }

        const defer = shouldDeferDoorApplyToMovementPhase(game, beatPlan, anchorSlot);
        const hasDoors = normalizeBeatPlanDoorStates(game, beatPlan.doorStates).length > 0;
        const allowDoors = checkRollsAllowDoorApply(beatPlan, resolvedRolls);
        if (
            hasDoors &&
            allowDoors &&
            (defer || mergeResult.injected.length > 0) &&
            applyDoorStatesFromBeatPlan(game, beatPlan, presentSlots)
        ) {
            if (defer) {
                dndLog(gameId, 'door_states_gated_on_roll', {
                    threadId,
                    count: beatPlan.doorStates?.length ?? 0
                });
            }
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
    }

    const movementResolution = oocOnlyBeat
        ? ({ resolution: { status: 'none' as const }, source: 'beatPlan' as const })
        : validateAndResolveMovement(game, beatPlan, presentSlots, userBatch);
    state.movementResolution = movementResolution;
    const validatedMovement = movementResolution.resolution;
    state.validatedMovement = validatedMovement;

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
    } else if (validatedMovement.status === 'none' && !oocOnlyBeat) {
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
    const queryText = [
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
    let movementAlreadyApplied = false;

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
    } else if (
        validatedMovement.status === 'accepted' &&
        game.dnd.explorationMap &&
        (hasBlueprintMapUpdateContent(validatedMovement.mapUpdate) ||
            hasMapUpdateContent(validatedMovement.mapUpdate))
    ) {
        if (
            scenario &&
            isBlueprintMode(game) &&
            validatedMovement.mapUpdate.levelTransition
        ) {
            await prepareBlueprintLevelTransitions(
                game,
                scenario,
                provider,
                validatedMovement.mapUpdate.levelTransition!
            );
        }
        applyValidatedPlayerMovement(game, validatedMovement, presentSlots);
        movementAlreadyApplied = true;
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
            toRoomId: validatedMovement.toRoomId,
            levelTransition: validatedMovement.mapUpdate.levelTransition?.toLevelId,
            threadId
        });
    }

    state.movementAlreadyApplied = movementAlreadyApplied;
    const lorePackId = scenario?.lorePackId ?? '';
    const [rules, lore] = await Promise.all([
        queryRules(host.env, queryText),
        queryLore(host.env, lorePackId, queryText)
    ]);
    dndLog(gameId, 'rag_query_done', {
        ms: Date.now() - ragStarted,
        ruleSnippets: rules.length,
        loreSnippets: lore.length,
        threadId
    });
    state.rules = rules;
    state.lore = lore;
}
