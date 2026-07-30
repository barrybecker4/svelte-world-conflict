import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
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
