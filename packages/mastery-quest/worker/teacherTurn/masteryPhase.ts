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

    applyMasteryDelta(state, evalResult.subSkillId, evalResult.masteryDelta, game.mq.subSkills);
    mqLog(ctx.gameId, 'mastery_delta_applied', {
        slotIndex,
        subSkillId: evalResult.subSkillId,
        delta: evalResult.masteryDelta,
        newMastery: state.subSkillMastery[evalResult.subSkillId],
        overall: state.overallMastery
    });

    const threshold = game.mq.masteryThreshold;
    let subSkillMastered = false;

    if (isSubSkillMastered(state, evalResult.subSkillId, threshold) && evalResult.nextSubSkillId) {
        subSkillMastered = true;
        const newCurrent = game.mq.subSkills.find(s => s.id === evalResult.nextSubSkillId);
        if (newCurrent) {
            state.currentSubSkillId = newCurrent.id;
            state.masteryLevel = 'recall';
            state.consecutiveMisses = 0;
        }
        const skill = game.mq.subSkills.find(s => s.id === evalResult.subSkillId);
        host.broadcastToGame(ctx.gameId, {
            type: 'subSkillMastered',
            slotIndex,
            studentName,
            subSkillId: evalResult.subSkillId,
            subSkillName: skill?.name ?? evalResult.subSkillId
        });
        mqLog(ctx.gameId, 'sub_skill_mastered', { slotIndex, subSkillId: evalResult.subSkillId });
    } else if (!evalResult.nextSubSkillId && !state.currentSubSkillId) {
        const next = nextSubSkillForStudent(state, game.mq.subSkills, threshold);
        if (next) state.currentSubSkillId = next.id;
    }

    let overallMastered = false;
    if (isOverallMastered(state, threshold) && !state.masteredAt) {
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

        const allStudents = Object.keys(game.mq.studentStates);
        const allDone = allStudents.every(s => game.mq.studentStates[s]?.masteredAt);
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
