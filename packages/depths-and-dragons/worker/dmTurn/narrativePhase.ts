import type { ChatMessage } from '@dnd/game-core/types';
import { appendChatMessage } from '@dnd/game-core/chat/chatTail';
import {
    DM_FIRST_TOKEN_TIMEOUT_MS,
    DM_TURN_TIMEOUT_MS,
    NARRATIVE_TOKEN_BATCH_WORDS
} from '@dnd/game-core/turn/sessionConstants';
import { formatCombatSceneAuthorityForPrompt } from '@dnd/game-core/turn/combat/combatSceneAuthority';
import { formatSpatialLockForPrompt } from '@dnd/game-core/map/view/explorationMapFormat';
import { buildDmSystemPrompt, selectHistoryForPrompt } from '../prompts';
import { verbosityMaxTokens, truncateToVerbosityLimit } from '../prompts/verbosityPrompts';
import { resolveNarrativeVerbosity } from '@dnd/game-core/game/narrativeVerbosity';
import { parseImageTag, batchNarrativeTokens, recoverNarrationAfterImageParse } from '../image/parseImageTag';
import { consumeNarrativeStream } from '../narrative/consumeNarrativeStream';
import { finalizeDmNarrative } from '../narrative/finalizeDmNarrative';
import { dndLog, dndWarn } from '../dndLog';
import type { BeatPlanReady, DmTurnCtx, MovementPhaseResult, NarrativePhaseResult } from './types';

export async function runNarrativePhase(
    ctx: DmTurnCtx,
    _beat: BeatPlanReady,
    movement: MovementPhaseResult
): Promise<NarrativePhaseResult> {
    const {
        gameId,
        host,
        game,
        userBatch,
        threadId,
        provider,
        presentSlots,
        oocOnlyBeat,
        oocKnowledgeBeat,
        historyThreadIds,
        turnStarted
    } = ctx;
    const { rules, lore, resolvedRolls, validatedMovement, movementResolution, beatPlan } = movement;

    const recentPlayerSlots = userBatch
        .filter((m): m is ChatMessage & { authorSlot: number } => m.authorSlot !== 'DM')
        .map(m => m.authorSlot);

    const system = buildDmSystemPrompt(game, rules, {
        threadId,
        presentSlots,
        recentPlayerSlots,
        oocOnlyBeat,
        oocKnowledgeBeat,
        lore,
        validatedMovement,
        movementClientIntentIgnored: movementResolution.clientIntentIgnored,
        beatPlan,
        resolvedRolls: resolvedRolls.length > 0 ? resolvedRolls : undefined
    });
    const history = selectHistoryForPrompt(game, historyThreadIds);
    const verbosity = resolveNarrativeVerbosity(game.dnd);

    host.broadcastToThread(gameId, threadId, { type: 'dmNarrativeStart', model: provider.narrativeModel }, game);
    dndLog(gameId, 'llm_stream_start', {
        threadId,
        systemChars: system.length,
        historyMessages: history.length,
        firstTokenTimeoutMs: DM_FIRST_TOKEN_TIMEOUT_MS,
        totalTimeoutMs: DM_TURN_TIMEOUT_MS
    });

    let narrative = await consumeNarrativeStream(
        gameId,
        provider.streamNarrative({
            system,
            rules,
            lore,
            history,
            userBatch,
            sheets: game.dnd.sheets,
            resolvedRolls: resolvedRolls.length > 0 ? resolvedRolls : undefined,
            combatSceneAuthority: formatCombatSceneAuthorityForPrompt(
                game,
                presentSlots[0],
                resolvedRolls.length > 0 ? resolvedRolls : undefined
            ),
            spatialLock:
                presentSlots[0] != null && game.dnd.explorationMap?.positions[String(presentSlots[0])]
                    ? formatSpatialLockForPrompt(game, presentSlots[0])
                    : undefined,
            maxTokens: verbosityMaxTokens(verbosity)
        }),
        {
            firstTokenMs: DM_FIRST_TOKEN_TIMEOUT_MS,
            totalMs: DM_TURN_TIMEOUT_MS,
            onText: text => {
                for (const batched of batchNarrativeTokens(text, NARRATIVE_TOKEN_BATCH_WORDS)) {
                    host.broadcastToThread(
                        gameId,
                        threadId,
                        { type: 'dmNarrative', kind: 'token', text: batched },
                        game
                    );
                }
            }
        }
    );

    const { clean, prompt } = parseImageTag(narrative);
    let textForFinalize = clean;
    if (!textForFinalize.trim() && narrative.trim().length >= 80) {
        textForFinalize = recoverNarrationAfterImageParse(narrative);
        dndWarn(gameId, 'narrative_recovered_after_image_parse', {
            streamChars: narrative.trim().length,
            recoveredChars: textForFinalize.length,
            hasImagePrompt: Boolean(prompt),
            threadId
        });
    }
    try {
        narrative = finalizeDmNarrative(textForFinalize, {
            userBatch,
            sheets: game.dnd.sheets,
            presentSlots,
            recentPlayerSlots
        });
        narrative = truncateToVerbosityLimit(narrative, verbosity);
    } catch (e) {
        if (prompt && textForFinalize.trim().length < 24) {
            narrative = `The scene unfolds: ${prompt}`;
            dndWarn(gameId, 'narrative_fallback_from_image_prompt', { threadId });
        } else {
            throw e;
        }
    }
    const dmMsg: ChatMessage = {
        id: crypto.randomUUID(),
        t: Date.now(),
        authorSlot: 'DM',
        kind: 'system',
        text: narrative,
        threadId,
        model: provider.narrativeModel
    };
    appendChatMessage(game.dnd, dmMsg);
    host.broadcastToThread(gameId, threadId, { type: 'dmNarrativeEnd', message: dmMsg }, game);
    dndLog(gameId, 'narrative_broadcast_done', {
        ms: Date.now() - turnStarted,
        chars: narrative.length,
        hasImagePrompt: Boolean(prompt),
        threadId
    });

    return { narrative, imagePrompt: prompt };
}
