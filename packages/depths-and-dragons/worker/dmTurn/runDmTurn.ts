import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import { appendChatMessage } from '@dnd/game-core/chat/chatTail';
import { normalizeUserBatchForDmTurn } from '@dnd/game-core/chat/normalizeUserBatch';
import { ensurePartyLayout } from '@dnd/game-core/party/partyMigration';
import { isBlueprintMode } from '@dnd/game-core/level/levelState';
import { bumpLastUpdateAt } from '@dnd/game-core/game/gameVersion';
import { visibleThreadIdsForActiveThread, presentSlotsForThread } from '../prompts';
import { getScenarioById } from '../scenarioData';
import { createLLMProvider } from '../llm';
import { createRagService } from '../rag';
import { createImageProvider } from '../image';
import { saveGameWithRetry } from '../persistence/saveGame';
import { notifyMultiplayerGameUpdate } from '../notifyMultiplayer';
import { generateSceneImage } from '../image/generateSceneImage';
import { dndLog, dndError } from '../dndLog';
import { runBeatPlanPhase } from './beatPlanPhase';
import { runMovementPhase } from './movementPhase';
import { runNarrativePhase } from './narrativePhase';
import { runBookkeepingPhase } from './bookkeeping/runBookkeepingPhase';
import { runEpiloguePhase } from './epiloguePhase';
import { captureHpAtTurnStart } from '@dnd/game-core/sheet/combat/pcDamageSync';
import {
    partyRoomIdsBySlot,
    partyRoomsChanged,
    resolveSceneImagePrompt
} from '@dnd/game-core/sceneImage/roomChangeImage';
import type { DmTurnCtx, DmTurnHost } from './types';

export async function executeDmTurn(
    host: DmTurnHost,
    gameId: string,
    threadId: string,
    userBatch: ChatMessage[],
    loadGameForSession: (gameId: string) => Promise<GameRecord | null>,
    preloaded?: GameRecord
): Promise<void> {
    const turnStarted = Date.now();
    const game = preloaded ?? (await loadGameForSession(gameId));
    if (!game) {
        throw new Error('Game not found');
    }
    if (game.status !== 'ACTIVE') {
        throw new Error(`Game is not active (status=${game.status})`);
    }
    ensurePartyLayout(game.dnd);

    userBatch = normalizeUserBatchForDmTurn(game, userBatch, threadId);
    if (userBatch.length === 0) {
        dndLog(gameId, 'dm_turn_skipped_empty_batch', { threadId });
        host.broadcastToThread(
            gameId,
            threadId,
            {
                type: 'sessionWorkerWarning',
                message:
                    'Your message was not included in this DM turn (party sync or duplicate turn). Try sending again.'
            },
            game
        );
        return;
    }

    for (const m of userBatch) {
        if (!m.threadId) m.threadId = threadId;
        if (!m.internal && !game.dnd.chatTail.some(c => c.id === m.id)) {
            appendChatMessage(game.dnd, m);
        }
    }

    const historyThreadIds = visibleThreadIdsForActiveThread(game, threadId);
    const scenario = getScenarioById(game.dnd.scenarioId);
    const provider = createLLMProvider(host.env, {
        narrativeModel: game.dnd.narrativeModel
    });
    const ragService = createRagService(host.env);
    const imageProvider = createImageProvider(host.env);
    const presentSlots = presentSlotsForThread(game, threadId);
    const oocOnlyBeat = userBatch.every(m => m.kind === 'ooc');
    const oocKnowledgeBeat = oocOnlyBeat && userBatch.every(m => m.oocIntent?.type === 'wwik');
    const blueprintMode = isBlueprintMode(game);
    const roomsBefore = partyRoomIdsBySlot(game, presentSlots);

    const ctx: DmTurnCtx = {
        gameId,
        threadId,
        game,
        userBatch,
        host,
        turnStarted,
        historyThreadIds,
        scenario,
        provider,
        ragService,
        imageProvider,
        presentSlots,
        oocOnlyBeat,
        oocKnowledgeBeat,
        blueprintMode,
        hpAtTurnStart: captureHpAtTurnStart(game)
    };

    const beatResult = await runBeatPlanPhase(ctx);
    if (beatResult.done) return;

    const ctxAfterBeat: DmTurnCtx = { ...ctx, threadId: beatResult.threadId };
    const movement = await runMovementPhase(ctxAfterBeat, beatResult);
    const narrative = await runNarrativePhase(ctxAfterBeat, beatResult, movement);
    await runBookkeepingPhase(ctxAfterBeat, beatResult, movement, narrative);
    await runEpiloguePhase(ctxAfterBeat, narrative);

    bumpLastUpdateAt(game);
    dndLog(gameId, 'save_start', { threadId: ctxAfterBeat.threadId });
    const saveStarted = Date.now();
    try {
        await saveGameWithRetry(host.env, game);
        host.rememberGame(game);
    } catch (e) {
        dndError(gameId, 'save_failed_after_narrative', {
            ms: Date.now() - saveStarted,
            error: e instanceof Error ? e.message : String(e),
            threadId: ctxAfterBeat.threadId
        });
        host.broadcastToThread(
            gameId,
            ctxAfterBeat.threadId,
            {
                type: 'sessionWorkerWarning',
                message:
                    'DM reply was sent but saving the game failed (version conflict). Refresh the page or send another message.'
            },
            game
        );
    }
    dndLog(gameId, 'save_done', { ms: Date.now() - saveStarted, threadId: ctxAfterBeat.threadId });

    host.broadcastGameUpdate(gameId, game, {
        type: 'gameUpdate',
        gameState: game,
        timestamp: Date.now()
    });
    void notifyMultiplayerGameUpdate(host.env, game);
    dndLog(gameId, 'dm_turn_complete', {
        ms: Date.now() - turnStarted,
        threadId: ctxAfterBeat.threadId
    });

    const roomsAfter = partyRoomIdsBySlot(game, presentSlotsForThread(game, ctxAfterBeat.threadId));
    const imagePrompt = resolveSceneImagePrompt({
        narrativePrompt: narrative.imagePrompt,
        roomsChanged: !oocOnlyBeat && partyRoomsChanged(roomsBefore, roomsAfter),
        game,
        anchorSlot: presentSlotsForThread(game, ctxAfterBeat.threadId)[0] ?? presentSlots[0] ?? 0
    });
    if (imagePrompt) {
        dndLog(gameId, 'scene_image_start', {
            promptChars: imagePrompt.length,
            threadId: ctxAfterBeat.threadId,
            fromNarrative: Boolean(narrative.imagePrompt?.trim()),
            roomsChanged: partyRoomsChanged(roomsBefore, roomsAfter)
        });
        void generateSceneImage(host, gameId, ctxAfterBeat.threadId, imagePrompt, game, imageProvider);
    }
}
