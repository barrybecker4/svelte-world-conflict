import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import { appendChatMessage } from '@dnd/game-core/chat/chatTail';
import { normalizeUserBatchForDmTurn } from '@dnd/game-core/chat/normalizeUserBatch';
import { ensurePartyLayout } from '@dnd/game-core/party/partyMigration';
import { emptyBeatPlan } from '@dnd/game-core/turn/playerBeatPlan';
import { applyPartyLayoutFromPlan } from '@dnd/game-core/turn/applyPlayerBeatPlan';
import { isBlueprintMode } from '@dnd/game-core/level/levelState';
import { bumpLastUpdateAt } from '@dnd/game-core/gameVersion';
import { visibleThreadIdsForActiveThread, presentSlotsForThread } from '../prompts';
import { getScenarioById } from '../scenarioData';
import { createLLMProvider } from '../llm/index';
import { createRagService } from '../rag/index';
import { createImageProvider } from '../image/index';
import { saveGameWithRetry } from '../gameStateClient';
import { notifyMultiplayerGameUpdate } from '../notifyMultiplayer';
import { generateSceneImage } from '../generateSceneImage';
import { dndLog, dndError } from '../dndLog';
import { runBeatPlanPhase } from './beatPlanPhase';
import { runMovementPhase } from './movementPhase';
import { runNarrativePhase } from './narrativePhase';
import { runBookkeepingPhase } from './bookkeepingPhase';
import { runEpiloguePhase } from './epiloguePhase';
import { captureHpAtTurnStart } from '@dnd/game-core/sheet/pcDamageSync';
import type { DmTurnHost, DmTurnState } from './types';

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
        if (!m.internal && !game.dnd.chatTail.some((c) => c.id === m.id)) {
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
    const oocOnlyBeat = userBatch.every((m) => m.kind === 'ooc');
    const blueprintMode = isBlueprintMode(game);
    const beatPlan = emptyBeatPlan();

    const state: DmTurnState = {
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
        blueprintMode,
        beatPlan,
        partyResult: applyPartyLayoutFromPlan(game, beatPlan, userBatch),
        movementResolution: { resolution: { status: 'none' }, source: 'beatPlan' },
        validatedMovement: { status: 'none' },
        movementAlreadyApplied: false,
        rules: [],
        lore: [],
        resolvedRolls: [],
        hpAtTurnStart: captureHpAtTurnStart(game),
        narrative: '',
        imagePrompt: null
    };

    const beatResult = await runBeatPlanPhase(state);
    if (beatResult.done) return;

    await runMovementPhase(state);
    await runNarrativePhase(state);
    await runBookkeepingPhase(state);
    await runEpiloguePhase(state);

    bumpLastUpdateAt(game);
    dndLog(gameId, 'save_start', { threadId });
    const saveStarted = Date.now();
    try {
        await saveGameWithRetry(host.env, game);
        host.rememberGame(game);
    } catch (e) {
        dndError(gameId, 'save_failed_after_narrative', {
            ms: Date.now() - saveStarted,
            error: e instanceof Error ? e.message : String(e),
            threadId
        });
        host.broadcastToThread(
            gameId,
            threadId,
            {
                type: 'sessionWorkerWarning',
                message:
                    'DM reply was sent but saving the game failed (version conflict). Refresh the page or send another message.'
            },
            game
        );
    }
    dndLog(gameId, 'save_done', { ms: Date.now() - saveStarted, threadId });

    host.broadcastGameUpdate(gameId, game, {
        type: 'gameUpdate',
        gameState: game,
        timestamp: Date.now()
    });
    void notifyMultiplayerGameUpdate(host.env, game);
    dndLog(gameId, 'dm_turn_complete', { ms: Date.now() - turnStarted, threadId });

    if (state.imagePrompt) {
        dndLog(gameId, 'scene_image_start', { promptChars: state.imagePrompt.length, threadId });
        void generateSceneImage(host, gameId, threadId, state.imagePrompt, game, state.imageProvider);
    }
}
