import type { TeacherTurnCtx, EvaluationResult, TurnHost } from './types';
import {
    buildResponseSystem,
    buildResponseUser,
    buildBroadcastSystem,
    buildOpeningBroadcastSystem,
    buildOpeningBroadcastUser
} from '../prompts/responsePrompts';
import { mqLog, mqWarn } from '../mqLog';
import type { TeachingMessage, MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
import type { LLMProvider } from '../llm/types';

export interface ResponsePhaseResult {
    individualMessage: TeachingMessage;
    broadcastMessage: TeachingMessage | null;
}

export async function runResponsePhase(
    ctx: TeacherTurnCtx,
    evalResult: EvaluationResult
): Promise<ResponsePhaseResult> {
    const { game, slotIndex, provider, host } = ctx;
    const state = game.mq.studentStates[String(slotIndex)];
    const now = Date.now();

    const broadcastMessage =
        evalResult.triggerBroadcast && evalResult.broadcastTopic
            ? await generateBroadcast(ctx, evalResult.broadcastTopic, now)
            : null;

    const individualMessage = await generateIndividualResponse(ctx, evalResult, now);

    if (broadcastMessage) {
        host.broadcastToGame(ctx.gameId, {
            type: 'teacherMessage',
            message: broadcastMessage
        });
    }

    host.broadcastToSlotAndObservers(
        ctx.gameId,
        slotIndex,
        {
            type: 'teacherMessage',
            message: individualMessage,
            slotIndex
        },
        game
    );

    return { individualMessage, broadcastMessage };
}

async function generateIndividualResponse(
    ctx: TeacherTurnCtx,
    evalResult: EvaluationResult,
    now: number
): Promise<TeachingMessage> {
    const { game, slotIndex, provider, host } = ctx;
    const state = game.mq.studentStates[String(slotIndex)];

    const isClarification = ctx.messageBatch.every(m => m.kind === 'question' || m.kind === 'helpRequest');
    const system = buildResponseSystem(game, slotIndex, evalResult, isClarification);
    const user = buildResponseUser(
        evalResult,
        state ?? {
            subSkillMastery: {},
            overallMastery: 0,
            currentSubSkillId: evalResult.subSkillId,
            masteryLevel: 'recall',
            consecutiveMisses: 0,
            chatHistory: []
        },
        game.mq.subSkills,
        isClarification
    );

    let content = '';

    host.broadcastToSlotAndObservers(
        ctx.gameId,
        slotIndex,
        {
            type: 'teacherStart',
            slotIndex,
            broadcast: false
        },
        game
    );

    try {
        for await (const chunk of provider.streamResponse({ system, history: [], userMessage: user })) {
            if (chunk.type === 'text' && chunk.data) {
                content += chunk.data;
                host.broadcastToSlotAndObservers(
                    ctx.gameId,
                    slotIndex,
                    {
                        type: 'teacherToken',
                        token: chunk.data,
                        slotIndex,
                        broadcast: false
                    },
                    game
                );
            }
        }
    } catch (e) {
        mqWarn(ctx.gameId, 'response_stream_failed', e);
        content = 'I had trouble generating a response. Please try again.';
    }

    const messageId = crypto.randomUUID();

    host.broadcastToSlotAndObservers(
        ctx.gameId,
        slotIndex,
        {
            type: 'teacherEnd',
            slotIndex,
            broadcast: false,
            messageId
        },
        game
    );

    content = fixTokenSpacing(content);
    mqLog(ctx.gameId, 'individual_response_ok', { slotIndex, chars: content.length });

    return {
        id: messageId,
        role: 'teacher',
        content,
        broadcast: false,
        targetSlot: slotIndex,
        subSkillId: evalResult.subSkillId,
        timestamp: now
    };
}

async function generateBroadcast(ctx: TeacherTurnCtx, broadcastTopic: string, now: number): Promise<TeachingMessage> {
    const { game, provider, host } = ctx;

    const system = buildBroadcastSystem(game, broadcastTopic);
    let content = '';

    host.broadcastToGame(ctx.gameId, { type: 'teacherStart', slotIndex: null, broadcast: true });

    try {
        for await (const chunk of provider.streamResponse({
            system,
            history: [],
            userMessage: 'Generate the class-wide explanation now.'
        })) {
            if (chunk.type === 'text' && chunk.data) {
                content += chunk.data;
                host.broadcastToGame(ctx.gameId, {
                    type: 'teacherToken',
                    token: chunk.data,
                    slotIndex: null,
                    broadcast: true
                });
            }
        }
    } catch (e) {
        mqWarn(ctx.gameId, 'broadcast_stream_failed', e);
        content = `Let\'s review "${broadcastTopic}" together.`;
    }

    content = fixTokenSpacing(content);
    const messageId = crypto.randomUUID();
    host.broadcastToGame(ctx.gameId, { type: 'teacherEnd', slotIndex: null, broadcast: true, messageId });
    mqLog(ctx.gameId, 'broadcast_ok', { chars: content.length });

    return {
        id: messageId,
        role: 'teacher',
        content,
        broadcast: true,
        targetSlot: null,
        timestamp: now
    };
}

/**
 * Generates and streams an opening welcome message to all students when the game starts.
 * The returned TeachingMessage should be pushed to game.mq.broadcastMessages and saved by the caller.
 */
export async function runOpeningBroadcast(
    host: TurnHost,
    gameId: string,
    game: MasteryQuestGameRecord,
    provider: LLMProvider
): Promise<TeachingMessage> {
    const system = buildOpeningBroadcastSystem(game);
    const user = buildOpeningBroadcastUser(game);
    let content = '';
    const now = Date.now();

    host.broadcastToGame(gameId, { type: 'teacherStart', slotIndex: null, broadcast: true });

    try {
        for await (const chunk of provider.streamResponse({ system, history: [], userMessage: user })) {
            if (chunk.type === 'text' && chunk.data) {
                content += chunk.data;
                host.broadcastToGame(gameId, {
                    type: 'teacherToken',
                    token: chunk.data,
                    slotIndex: null,
                    broadcast: true
                });
            }
        }
    } catch (e) {
        mqWarn(gameId, 'opening_broadcast_stream_failed', e);
        const firstSkill = game.mq.subSkills[0];
        content = `Welcome, everyone! Today we're diving into "${game.mq.topic}". Let's start with ${firstSkill?.name ?? 'the basics'} — ${firstSkill?.description ?? 'what do you already know about this topic?'} Go ahead and share your first answer!`;
    }

    content = fixTokenSpacing(content);
    const messageId = crypto.randomUUID();
    host.broadcastToGame(gameId, { type: 'teacherEnd', slotIndex: null, broadcast: true, messageId });
    mqLog(gameId, 'opening_broadcast_ok', { chars: content.length });

    return {
        id: messageId,
        role: 'teacher',
        content,
        broadcast: true,
        targetSlot: null,
        timestamp: now
    };
}

/**
 * Workers AI sometimes serializes numeric tokens as JSON numbers instead of strings,
 * silently dropping the leading space that is part of the token in Llama's tokenizer
 * (e.g. the token " 4" arrives as {"response":4} → "4" instead of " 4").
 * This repairs the two most common visible artefacts:
 *   "what is4 + 2?"  →  "what is 4 + 2?"
 *   "8 -3?"          →  "8 - 3?"
 */
function fixTokenSpacing(text: string): string {
    // Word character immediately followed by a digit: "is4" → "is 4"
    text = text.replace(/([a-zA-Z])(\d)/g, '$1 $2');
    // Arithmetic operator immediately followed by a digit, when the operator itself
    // has a space before it (binary operator, not unary sign): "8 -3" → "8 - 3"
    text = text.replace(/([ ])([+\-*/])(\d)/g, '$1$2 $3');
    return text;
}
