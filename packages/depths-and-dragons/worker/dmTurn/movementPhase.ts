import { buildRagQueryBias } from '../../src/lib/game/scenario/objectiveProgress';
import { bumpLastUpdateAt } from '../../src/lib/game/gameVersion';
import { hasBlueprintMapUpdateContent } from '../../src/lib/game/level/applyBlueprintMapUpdate';
import { isBlueprintMode } from '../../src/lib/game/level/levelState';
import { hasMapUpdateContent } from '../../src/lib/game/map/explorationMap';
import { applyValidatedPlayerMovement } from '../../src/lib/game/sheet/sheetUpdates';
import { validateAndResolveMovement } from '../../src/lib/game/turn/applyPlayerBeatPlan';
import { selectEventsForPrompt } from '../../src/lib/game/event/eventLogVisibility';
import { createRng } from '../../src/lib/game/dice/dice';
import { resolveRollsFromPlan } from '../../src/lib/game/turn/applyPlayerBeatPlan';
import { formatPlayerTurnsForBookkeeping } from '../formatChatForLlm';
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
        beatPlan,
        presentSlots,
        oocOnlyBeat,
        historyThreadIds,
        scenario,
        provider
    } = state;
    const threadId = state.threadId;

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
    } else if (movementResolution.source === 'playerTextFallback') {
        dndLog(gameId, 'movement_beat_plan_fallback', {
            status: validatedMovement.status,
            threadId,
            ...(validatedMovement.status === 'accepted'
                ? { toRoomId: validatedMovement.toRoomId }
                : validatedMovement.status === 'rejected'
                  ? { reason: validatedMovement.reason }
                  : {})
        });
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
        const playerTurns = formatPlayerTurnsForBookkeeping(userBatch, game.dnd.sheets);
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
        applyValidatedPlayerMovement(game, validatedMovement, presentSlots, playerTurns);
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

    const resolvedRolls = resolveRollsFromPlan(beatPlan, {
        sheets: game.dnd.sheets,
        rng: createRng()
    });
    if (resolvedRolls.length > 0) {
        dndLog(gameId, 'rolls_resolved', { count: resolvedRolls.length, threadId });
    }
    state.resolvedRolls = resolvedRolls;
}
