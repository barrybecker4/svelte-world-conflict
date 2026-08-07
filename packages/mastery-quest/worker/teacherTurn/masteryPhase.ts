import type { TeacherTurnCtx, EvaluationResult } from './types';
import type { TeachingMessage } from '@mastery-quest/game-core/types';
import {
    applyMasteryDelta,
    isOverallMastered,
    isSubSkillMastered,
    markStudentMastered,
    nextSubSkillForStudent
} from '@mastery-quest/game-core/mastery';
import { mqLog } from '../mqLog';
import type { ResponsePhaseResult } from './responsePhase';

export async function runMasteryPhase(
    ctx: TeacherTurnCtx,
    evalResult: EvaluationResult,
    responseResult: ResponsePhaseResult,
    studentMessages: Array<{ kind: string; text: string; timestamp: number }>
): Promise<{ subSkillMastered: boolean; overallMastered: boolean }> {
    const { game, slotIndex, host } = ctx;
    const slotKey = String(slotIndex);
    let state = game.mq.studentStates[slotKey];

    if (!state) {
        mqLog(ctx.gameId, 'mastery_phase_no_state', { slotIndex });
        return { subSkillMastered: false, overallMastered: false };
    }

    const studentName = game.players[slotIndex]?.name ?? `Student ${slotIndex + 1}`;
    const now = Date.now();

    for (const msg of studentMessages) {
        const studentKind = msg.kind === 'question' || msg.kind === 'helpRequest' ? 'question' : 'answer';
        const studentMessage: TeachingMessage = {
            id: crypto.randomUUID(),
            role: 'student',
            content: msg.text,
            broadcast: false,
            targetSlot: slotIndex,
            studentKind,
            subSkillId: evalResult.subSkillId,
            timestamp: msg.timestamp
        };
        state.chatHistory.push(studentMessage);
    }

    if (responseResult.broadcastMessage) {
        game.mq.broadcastMessages.push(responseResult.broadcastMessage);
    }
    state.chatHistory.push(responseResult.individualMessage);

    // Already mastered the topic — keep chat history, skip further score changes.
    if (state.masteredAt) {
        return { subSkillMastered: false, overallMastered: false };
    }

    const threshold = game.mq.masteryThreshold;
    const masteryBefore = state.subSkillMastery[evalResult.subSkillId] ?? 0;

    applyMasteryDelta(state, evalResult.subSkillId, evalResult.masteryDelta, game.mq.subSkills);
    mqLog(ctx.gameId, 'mastery_delta_applied', {
        slotIndex,
        subSkillId: evalResult.subSkillId,
        delta: evalResult.masteryDelta,
        newMastery: state.subSkillMastery[evalResult.subSkillId],
        overall: state.overallMastery
    });

    const masteryAfter = state.subSkillMastery[evalResult.subSkillId] ?? 0;
    const crossedThreshold = masteryBefore < threshold && masteryAfter >= threshold;
    let subSkillMastered = false;

    // Advance to the first unfinished skill when the evaluated skill is done.
    // Recovers from grinding a capped 100% skill while an earlier one is still short.
    if (isSubSkillMastered(state, evalResult.subSkillId, threshold)) {
        const next =
            (evalResult.nextSubSkillId
                ? game.mq.subSkills.find(s => s.id === evalResult.nextSubSkillId)
                : null) ?? nextSubSkillForStudent(state, game.mq.subSkills, threshold);

        if (next && next.id !== state.currentSubSkillId) {
            state.currentSubSkillId = next.id;
            state.masteryLevel = 'recall';
            state.consecutiveMisses = 0;
        }
    } else if (!state.currentSubSkillId) {
        const next = nextSubSkillForStudent(state, game.mq.subSkills, threshold);
        if (next) state.currentSubSkillId = next.id;
    }

    if (crossedThreshold) {
        subSkillMastered = true;
        const skill = game.mq.subSkills.find(s => s.id === evalResult.subSkillId);
        host.broadcastToGame(ctx.gameId, {
            type: 'subSkillMastered',
            slotIndex,
            studentName,
            subSkillId: evalResult.subSkillId,
            subSkillName: skill?.name ?? evalResult.subSkillId
        });
        mqLog(ctx.gameId, 'sub_skill_mastered', { slotIndex, subSkillId: evalResult.subSkillId });
    }

    let overallMastered = false;
    if (isOverallMastered(state, game.mq.subSkills, threshold) && !state.masteredAt) {
        overallMastered = true;
        markStudentMastered(game.mq, slotIndex, now);
        const rank = game.mq.winnersInOrder.length;
        host.broadcastToGame(ctx.gameId, {
            type: 'studentMastered',
            slotIndex,
            studentName,
            rank
        });
        mqLog(ctx.gameId, 'student_mastered', { slotIndex, rank });

        const studentSlots = Object.entries(game.playerRoles)
            .filter(([, role]) => role === 'student')
            .map(([slot]) => slot);
        const allDone =
            studentSlots.length > 0 &&
            studentSlots.every(s => game.mq.studentStates[s]?.masteredAt);
        if (allDone) {
            game.status = 'COMPLETED';
            host.broadcastToGame(ctx.gameId, {
                type: 'gameCompleted',
                winnersInOrder: game.mq.winnersInOrder
            });
        }
    }

    return { subSkillMastered, overallMastered };
}
