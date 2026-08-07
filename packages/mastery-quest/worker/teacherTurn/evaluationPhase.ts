import { z } from 'zod';
import type { TeacherTurnCtx, EvaluationResult } from './types';
import { buildEvaluationSystem, buildEvaluationUser, EVALUATION_SCHEMA_HINT } from '../prompts/evaluationPrompts';
import { sanitizeEvaluationResult } from './sanitizeEvaluation';
import { mqLog, mqWarn } from '../mqLog';

const EvaluationSchema = z.object({
    correct: z.boolean(),
    masteryDelta: z.number().min(-10).max(20),
    subSkillId: z.string(),
    misconception: z.string().nullable().optional(),
    triggerBroadcast: z.boolean(),
    broadcastTopic: z.string().nullable().optional(),
    nextSubSkillId: z.string().nullable().optional(),
    shouldGenerateImage: z.boolean(),
    imagePrompt: z.string().nullable().optional()
});

function parseEvaluation(raw: unknown): EvaluationResult | null {
    const result = EvaluationSchema.safeParse(raw);
    if (!result.success) return null;
    const d = result.data;
    return {
        correct: d.correct,
        masteryDelta: d.masteryDelta,
        subSkillId: d.subSkillId,
        misconception: d.misconception ?? undefined,
        triggerBroadcast: d.triggerBroadcast,
        broadcastTopic: d.broadcastTopic ?? undefined,
        nextSubSkillId: d.nextSubSkillId ?? undefined,
        shouldGenerateImage: d.shouldGenerateImage,
        imagePrompt: d.imagePrompt ?? undefined
    };
}

export async function runEvaluationPhase(ctx: TeacherTurnCtx): Promise<EvaluationResult> {
    const { game, slotIndex, messageBatch, provider } = ctx;
    const state = game.mq.studentStates[String(slotIndex)];

    const currentSubSkillId = state?.currentSubSkillId ?? game.mq.subSkills[0]?.id ?? '';

    mqLog(ctx.gameId, 'eval_phase_start', { slotIndex, subSkillId: currentSubSkillId });

    const system = buildEvaluationSystem(game, slotIndex);
    const user = buildEvaluationUser(
        messageBatch.map(m => ({ kind: m.kind, text: m.text })),
        state ?? {
            subSkillMastery: {},
            overallMastery: 0,
            currentSubSkillId,
            masteryLevel: 'recall',
            consecutiveMisses: 0,
            chatHistory: []
        },
        game.mq.subSkills,
        game.mq.broadcastMessages
    );

    try {
        const raw = await provider.generateStructured<EvaluationResult>({
            system,
            user,
            schemaHint: EVALUATION_SCHEMA_HINT,
            parse: parseEvaluation
        });

        const onlyClarifications = messageBatch.every(m => m.kind === 'question' || m.kind === 'helpRequest');
        const result = sanitizeEvaluationResult(raw, {
            currentSubSkillId,
            subSkills: game.mq.subSkills,
            masteryThreshold: game.mq.masteryThreshold,
            currentMastery: state?.subSkillMastery[currentSubSkillId] ?? 0,
            subSkillMastery: state?.subSkillMastery ?? {},
            onlyClarifications
        });

        if (result.subSkillId !== raw.subSkillId || result.masteryDelta !== raw.masteryDelta) {
            mqLog(ctx.gameId, 'eval_phase_sanitized', {
                slotIndex,
                rawSubSkillId: raw.subSkillId,
                rawDelta: raw.masteryDelta,
                rawCorrect: raw.correct,
                subSkillId: result.subSkillId,
                delta: result.masteryDelta,
                correct: result.correct
            });
        }

        mqLog(ctx.gameId, 'eval_phase_ok', {
            slotIndex,
            correct: result.correct,
            delta: result.masteryDelta,
            subSkillId: result.subSkillId
        });
        return result;
    } catch (e) {
        mqWarn(ctx.gameId, 'eval_phase_failed', e);
        return {
            correct: false,
            masteryDelta: 0,
            subSkillId: currentSubSkillId,
            triggerBroadcast: false,
            shouldGenerateImage: false
        };
    }
}
