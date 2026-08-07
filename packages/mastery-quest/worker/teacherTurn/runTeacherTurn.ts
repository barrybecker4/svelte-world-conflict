import type { MasteryQuestGameRecord, TeachingMessage } from '@mastery-quest/game-core/types';
import type { TurnHost, TeacherTurnCtx } from './types';
import type { QueuedMessage } from '../session/types';
import { createLLMProvider } from '../llm/index';
import { runEvaluationPhase } from './evaluationPhase';
import { runResponsePhase } from './responsePhase';
import { runMasteryPhase } from './masteryPhase';
import { saveGameWithRetry } from '../persistence/saveGame';
import { generateConceptImage } from '../image/generateConceptImage';
import { mqLog, mqError } from '../mqLog';
import { GameStatsService } from '../../src/lib/server/storage/GameStatsService';

export async function executeTeacherTurn(
    host: TurnHost,
    gameId: string,
    slotIndex: number,
    messageBatch: QueuedMessage[],
    loadGame: (id: string) => Promise<MasteryQuestGameRecord | null>
): Promise<void> {
    const game = await loadGame(gameId);
    if (!game) {
        mqError(gameId, 'teacher_turn_game_not_found', { slotIndex });
        return;
    }
    if (game.status !== 'ACTIVE') {
        mqLog(gameId, 'teacher_turn_skipped_not_active', { slotIndex, status: game.status });
        return;
    }

    const existingState = game.mq.studentStates[String(slotIndex)];
    if (existingState?.masteredAt) {
        mqLog(gameId, 'teacher_turn_already_mastered', { slotIndex });
        await acknowledgeAlreadyMastered(host, gameId, game, slotIndex, messageBatch);
        return;
    }

    const provider = createLLMProvider(host.env);

    const ctx: TeacherTurnCtx = {
        gameId,
        slotIndex,
        game,
        messageBatch,
        host,
        provider,
        turnStarted: Date.now()
    };

    // Phase 1: Evaluate the student's answer
    const evalResult = await runEvaluationPhase(ctx);

    // Phase 2: Generate and stream responses (individual + optional broadcast)
    const responseResult = await runResponsePhase(ctx, evalResult);

    // Phase 3: Apply mastery updates deterministically (no LLM)
    const studentMessages = messageBatch.map(m => ({
        kind: m.kind,
        text: m.text,
        timestamp: m.timestamp
    }));
    await runMasteryPhase(ctx, evalResult, responseResult, studentMessages);

    const completedThisTurn = game.status === 'COMPLETED';

    // Persist and broadcast updated game state
    try {
        await saveGameWithRetry(host.env, game);
        if (completedThisTurn) {
            await GameStatsService.createFromKv(host.env.MQ_KV).recordGameCompleted(game);
        }
    } catch (e) {
        mqError(gameId, 'teacher_turn_save_failed', e);
    }
    host.rememberGame(game);

    host.broadcastGameUpdate(gameId, game, { type: 'gameUpdate', gameState: game });

    // Async image generation (fire-and-forget after turn completes)
    if (
        evalResult.shouldGenerateImage &&
        evalResult.imagePrompt &&
        host.env.CONCEPT_IMAGES &&
        host.env.SESSION_PUBLIC_URL
    ) {
        void generateConceptImageAndBroadcast(
            host,
            gameId,
            slotIndex,
            evalResult.imagePrompt,
            responseResult.individualMessage.id,
            game
        );
    }

    mqLog(gameId, 'teacher_turn_complete', {
        slotIndex,
        ms: Date.now() - ctx.turnStarted
    });
}

async function acknowledgeAlreadyMastered(
    host: TurnHost,
    gameId: string,
    game: MasteryQuestGameRecord,
    slotIndex: number,
    messageBatch: QueuedMessage[]
): Promise<void> {
    const state = game.mq.studentStates[String(slotIndex)];
    if (!state) return;

    const now = Date.now();
    for (const msg of messageBatch) {
        const studentKind = msg.kind === 'question' || msg.kind === 'helpRequest' ? 'question' : 'answer';
        state.chatHistory.push({
            id: crypto.randomUUID(),
            role: 'student',
            content: msg.text,
            broadcast: false,
            targetSlot: slotIndex,
            studentKind,
            timestamp: msg.timestamp
        });
    }

    const content =
        "You've already mastered this topic — nice work! Wait for classmates to finish, or start a new classroom when you're ready for another challenge.";
    const individualMessage: TeachingMessage = {
        id: crypto.randomUUID(),
        role: 'teacher',
        content,
        broadcast: false,
        targetSlot: slotIndex,
        timestamp: now
    };
    state.chatHistory.push(individualMessage);

    host.broadcastToSlotAndObservers(
        gameId,
        slotIndex,
        { type: 'teacherStart', slotIndex, broadcast: false, messageId: individualMessage.id },
        game
    );
    host.broadcastToSlotAndObservers(
        gameId,
        slotIndex,
        { type: 'teacherToken', token: content, slotIndex, broadcast: false },
        game
    );
    host.broadcastToSlotAndObservers(
        gameId,
        slotIndex,
        { type: 'teacherEnd', slotIndex, broadcast: false, messageId: individualMessage.id },
        game
    );

    try {
        await saveGameWithRetry(host.env, game);
    } catch (e) {
        mqError(gameId, 'teacher_turn_save_failed', e);
    }
    host.rememberGame(game);
    host.broadcastGameUpdate(gameId, game, { type: 'gameUpdate', gameState: game });
}

async function generateConceptImageAndBroadcast(
    host: TurnHost,
    gameId: string,
    slotIndex: number,
    imagePrompt: string,
    messageId: string,
    game: MasteryQuestGameRecord
): Promise<void> {
    try {
        const url = await generateConceptImage(host.env, imagePrompt, gameId);
        if (!url) return;

        game.mq.pendingImagesBySlot[String(slotIndex)] = { url, messageId };
        host.rememberGame(game);

        host.broadcastToSlotAndObservers(
            gameId,
            slotIndex,
            {
                type: 'conceptImage',
                slotIndex,
                imageUrl: url,
                messageId
            },
            game
        );

        mqLog(gameId, 'concept_image_broadcast', { slotIndex, url });
    } catch (e) {
        mqError(gameId, 'concept_image_failed', e);
    }
}
