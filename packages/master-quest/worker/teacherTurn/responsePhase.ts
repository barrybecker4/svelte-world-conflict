import type { TeacherTurnCtx, EvaluationResult } from './types';
import {
    buildResponseSystem,
    buildResponseUser,
    buildBroadcastSystem
} from '../prompts/responsePrompts';
import { mqLog, mqWarn } from '../mqLog';
import type { TeachingMessage } from '@master-quest/game-core/types';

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

    const broadcastMessage = evalResult.triggerBroadcast && evalResult.broadcastTopic
        ? await generateBroadcast(ctx, evalResult.broadcastTopic, now)
        : null;

    const individualMessage = await generateIndividualResponse(ctx, evalResult, now);

    if (broadcastMessage) {
        host.broadcastToGame(ctx.gameId, {
            type: 'teacherMessage',
            message: broadcastMessage
        });
    }

    host.broadcastToSlotAndObservers(ctx.gameId, slotIndex, {
        type: 'teacherMessage',
        message: individualMessage,
        slotIndex
    }, game);

    return { individualMessage, broadcastMessage };
}

async function generateIndividualResponse(
    ctx: TeacherTurnCtx,
    evalResult: EvaluationResult,
    now: number
): Promise<TeachingMessage> {
    const { game, slotIndex, provider, host } = ctx;
    const state = game.mq.studentStates[String(slotIndex)];

    const system = buildResponseSystem(game, slotIndex, evalResult);
    const user = buildResponseUser(evalResult, state ?? {
        subSkillMastery: {},
        overallMastery: 0,
        currentSubSkillId: evalResult.subSkillId,
        masteryLevel: 'recall',
        consecutiveMisses: 0,
        chatHistory: []
    }, game.mq.subSkills);

    let content = '';

    host.broadcastToSlotAndObservers(ctx.gameId, slotIndex, {
        type: 'teacherStart',
        slotIndex,
        broadcast: false
    }, game);

    try {
        for await (const chunk of provider.streamResponse({ system, history: [], userMessage: user })) {
            if (chunk.type === 'text' && chunk.data) {
                content += chunk.data;
                host.broadcastToSlotAndObservers(ctx.gameId, slotIndex, {
                    type: 'teacherToken',
                    token: chunk.data,
                    slotIndex,
                    broadcast: false
                }, game);
            }
        }
    } catch (e) {
        mqWarn(ctx.gameId, 'response_stream_failed', e);
        content = 'I had trouble generating a response. Please try again.';
    }

    const messageId = crypto.randomUUID();

    host.broadcastToSlotAndObservers(ctx.gameId, slotIndex, {
        type: 'teacherEnd',
        slotIndex,
        broadcast: false,
        messageId
    }, game);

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

async function generateBroadcast(
    ctx: TeacherTurnCtx,
    broadcastTopic: string,
    now: number
): Promise<TeachingMessage> {
    const { game, provider, host } = ctx;

    const system = buildBroadcastSystem(game, broadcastTopic);
    let content = '';

    host.broadcastToGame(ctx.gameId, { type: 'teacherStart', slotIndex: null, broadcast: true });

    try {
        for await (const chunk of provider.streamResponse({ system, history: [], userMessage: 'Generate the class-wide explanation now.' })) {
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
