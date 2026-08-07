import type { MasteryQuestGameRecord, StudentState, SubSkill, TeachingMessage } from '@mastery-quest/game-core/types';
import { isStruggling } from '@mastery-quest/game-core/mastery';

export const EVALUATION_SCHEMA_HINT = `Schema: { "correct": boolean, "masteryDelta": number (-10 to 20), "subSkillId": string, "misconception": string|null, "triggerBroadcast": boolean, "broadcastTopic": string|null, "nextSubSkillId": string|null, "shouldGenerateImage": boolean, "imagePrompt": string|null }`;

export function buildEvaluationSystem(game: MasteryQuestGameRecord, slotIndex: number): string {
    const state = game.mq.studentStates[String(slotIndex)];
    const studentName = game.players[slotIndex]?.name ?? `Student ${slotIndex + 1}`;
    const currentSkill = game.mq.subSkills.find(s => s.id === state?.currentSubSkillId);
    const struggling = state ? isStruggling(state) : false;

    const otherStudentsMisconceptions = gatherRecentMisconceptions(game, slotIndex);
    const currentId = state?.currentSubSkillId ?? game.mq.subSkills[0]?.id ?? '';

    return `You are an expert AI teacher evaluating a student's response.

Topic: "${game.mq.topic}"
Student: ${studentName}
Current sub-skill being taught: ${currentSkill ? `"${currentSkill.name}" — ${currentSkill.description}` : 'none'}
Current sub-skill id (REQUIRED for subSkillId): ${currentId || 'none'}
Student mastery on this sub-skill: ${state?.subSkillMastery[currentId] ?? 0}%
Student is struggling: ${struggling}
Consecutive misses: ${state?.consecutiveMisses ?? 0}

All sub-skills (in order):
${game.mq.subSkills.map(s => `  ${s.order}. [${s.id}] ${s.name}: ${s.description}`).join('\n')}

Evaluate the student's answer. Respond with JSON only.

Rules:
- Grade ONLY against the most recent question or problem the teacher asked (see "Question to grade" in the user message). Ignore earlier unrelated questions.
- Always set subSkillId to "${currentId}" — never a previous or future sub-skill.
- Accept mathematically equivalent answers as CORRECT. Examples: "2^7" and "128" are the same; "1/2" and "0.5" are the same; simplified vs unsimplified expressions that are equal are the same; different but valid units/forms that match the asked result are the same. Prefer the form that matches the skill's goal when both are valid, but do NOT mark either wrong.
- Do not require a specific notation, decimal, fraction, or expanded form unless the question explicitly asked for that form.
- masteryDelta: +10 to +20 for correct answers, -5 for wrong answers, 0 for questions / help requests / off-topic
- If the student's input is tagged [question] (or [helpRequest]): this is a clarification request, NOT an answer attempt. Set correct=false, masteryDelta=0, triggerBroadcast=false. Identify which concept they are confused about in misconception if useful.
- triggerBroadcast: set to true if this misconception seems common (it also appeared in: ${otherStudentsMisconceptions.length > 0 ? otherStudentsMisconceptions.join(', ') : 'none so far'})
- nextSubSkillId: set to the NEXT sub-skill id if current is now mastered (>= ${game.mq.masteryThreshold}% after delta), else null
- shouldGenerateImage: true ONLY for concepts that a picture clarifies without needing readable text or math notation — anatomy/biology structures, cells, DNA, circuits, maps, physical 3D shapes, ecosystems, science equipment. Set false for algebra, arithmetic, exponents, roots, fractions-as-symbols, equations, formulas, or any illustration that would require correct numbers/letters/operators on the image (image models garble those into nonsense). Prefer no image over a bad one.
- imagePrompt: when shouldGenerateImage is true, describe a TEXT-FREE physical or spatial diagram (e.g. "side-by-side cutaway of prokaryotic vs eukaryotic cells, icons only, no words"). Never ask for equations, formulas, fractions, exponents, or labeled math. If shouldGenerateImage is false, set imagePrompt to null`;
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
    const questionToGrade = extractLastTeacherQuestion(state.chatHistory, recentBroadcasts);

    return `Recent conversation:
${fullContext || '(start of session)'}

Question to grade (most recent teacher prompt — judge the student's answer against THIS only):
${questionToGrade ?? '(no prior teacher question — if the student volunteered an answer, judge it against the current sub-skill)'}

Student's current input:
${studentInput}

Current sub-skill id: ${state.currentSubSkillId ?? 'unknown'}
Current sub-skill: ${currentSkill?.name ?? 'unknown'}

Remember: equivalent mathematical forms are correct. Grade only the question above.`;
}

/** Prefer the latest private teacher message; fall back to latest broadcast. */
export function extractLastTeacherQuestion(
    chatHistory: TeachingMessage[],
    recentBroadcasts: Array<{ content: string }> = []
): string | null {
    for (let i = chatHistory.length - 1; i >= 0; i--) {
        const m = chatHistory[i];
        if (m.role === 'teacher' && !m.broadcast && m.content.trim()) {
            return m.content.trim();
        }
    }
    for (let i = recentBroadcasts.length - 1; i >= 0; i--) {
        const content = recentBroadcasts[i]?.content?.trim();
        if (content) return content;
    }
    return null;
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
