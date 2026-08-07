import type { MasteryQuestGameRecord, StudentState, SubSkill } from '@mastery-quest/game-core/types';
import { isStruggling } from '@mastery-quest/game-core/mastery';

export const EVALUATION_SCHEMA_HINT = `Schema: { "correct": boolean, "masteryDelta": number (-10 to 20), "subSkillId": string, "misconception": string|null, "triggerBroadcast": boolean, "broadcastTopic": string|null, "nextSubSkillId": string|null, "shouldGenerateImage": boolean, "imagePrompt": string|null }`;

export function buildEvaluationSystem(game: MasteryQuestGameRecord, slotIndex: number): string {
    const state = game.mq.studentStates[String(slotIndex)];
    const studentName = game.players[slotIndex]?.name ?? `Student ${slotIndex + 1}`;
    const currentSkill = game.mq.subSkills.find(s => s.id === state?.currentSubSkillId);
    const struggling = state ? isStruggling(state) : false;

    const otherStudentsMisconceptions = gatherRecentMisconceptions(game, slotIndex);

    return `You are an expert AI teacher evaluating a student's response.

Topic: "${game.mq.topic}"
Student: ${studentName}
Current sub-skill being taught: ${currentSkill ? `"${currentSkill.name}" — ${currentSkill.description}` : 'none'}
Student mastery on this sub-skill: ${state?.subSkillMastery[state.currentSubSkillId ?? ''] ?? 0}%
Student is struggling: ${struggling}
Consecutive misses: ${state?.consecutiveMisses ?? 0}

All sub-skills (in order):
${game.mq.subSkills.map(s => `  ${s.order}. [${s.id}] ${s.name}: ${s.description}`).join('\n')}

Evaluate the student's answer. Respond with JSON only.

Rules:
- masteryDelta: +10 to +20 for correct answers, -5 for wrong answers, 0 for questions / help requests / off-topic
- If the student's input is tagged [question] (or [helpRequest]): this is a clarification request, NOT an answer attempt. Set correct=false, masteryDelta=0, triggerBroadcast=false. Identify which concept they are confused about in misconception if useful.
- triggerBroadcast: set to true if this misconception seems common (it also appeared in: ${otherStudentsMisconceptions.length > 0 ? otherStudentsMisconceptions.join(', ') : 'none so far'})
- nextSubSkillId: set to the NEXT sub-skill id if current is now mastered (>= ${game.mq.masteryThreshold}% after delta), else null
- shouldGenerateImage: true when the concept is inherently visual — anatomy/biology diagrams, scientific structures (cells, DNA, circuits), spatial or geometric relationships, charts, maps, or any time a picture is materially clearer than words alone; also use when introducing a new visual sub-skill for the first time
- imagePrompt: concise description of exactly what to illustrate (e.g. "labeled diagram comparing prokaryotic and eukaryotic cell structure") if shouldGenerateImage is true, else null`;
}

export function buildEvaluationUser(
    studentMessages: Array<{ kind: string; text: string }>,
    state: StudentState,
    subSkills: SubSkill[],
    recentBroadcasts: Array<{ content: string }> = []
): string {
    const currentSkill = subSkills.find(s => s.id === state.currentSubSkillId);
    const recentHistory = state.chatHistory.slice(-6);

    const broadcastText = recentBroadcasts
        .slice(-2)
        .map(m => `Teacher (to class): ${m.content}`)
        .join('\n');

    const historyText = recentHistory
        .map(m => {
            if (m.role === 'teacher' && m.broadcast) return `Teacher (to class): ${m.content}`;
            if (m.role === 'teacher') return `Teacher (to student): ${m.content}`;
            return `Student: ${m.content}`;
        })
        .join('\n');

    const fullContext = [broadcastText, historyText].filter(Boolean).join('\n');

    const studentInput = studentMessages.map(m => `[${m.kind}] ${m.text}`).join('\n');

    return `Recent conversation:
${fullContext || '(start of session)'}

Student's current input:
${studentInput}

Current sub-skill: ${currentSkill?.name ?? 'unknown'}`;
}

function gatherRecentMisconceptions(game: MasteryQuestGameRecord, excludeSlot: number): string[] {
    const result: string[] = [];
    for (const [slot, state] of Object.entries(game.mq.studentStates)) {
        if (Number(slot) === excludeSlot) continue;
        const recent = state.chatHistory.slice(-10);
        for (const msg of recent) {
            if (msg.role === 'teacher' && msg.content.toLowerCase().includes('misconception')) {
                result.push(`slot ${slot}`);
                break;
            }
        }
    }
    return result;
}
