import type { MasterQuestGameRecord, StudentState, SubSkill, TeacherStyle } from '@master-quest/game-core/types';
import { isStruggling } from '@master-quest/game-core/mastery';
import type { EvaluationResult } from '../teacherTurn/types';

const STYLE_INSTRUCTIONS: Record<TeacherStyle, string> = {
    encouraging: 'Be warm, positive, and encouraging. Celebrate effort. Use phrases like "Great try!", "You\'re getting closer!", "Almost there!"',
    neutral: 'Be clear, direct, and factual. Professional tone without excessive praise or criticism.',
    socratic: 'Ask probing questions to guide the student to discover the answer themselves. Do not give answers directly — lead with questions.',
    gameshow: 'Be energetic and game-show-like! Use dramatic pauses, point tallies, and exciting commentary. Keep it fun and competitive.'
};

export function buildResponseSystem(
    game: MasterQuestGameRecord,
    slotIndex: number,
    evalResult: EvaluationResult
): string {
    const state = game.mq.studentStates[String(slotIndex)];
    const studentName = game.players[slotIndex]?.name ?? `Student ${slotIndex + 1}`;
    const style = game.mq.teacherStyle;
    const currentSkill = game.mq.subSkills.find((s) => s.id === evalResult.subSkillId);
    const nextSkill = evalResult.nextSubSkillId
        ? game.mq.subSkills.find((s) => s.id === evalResult.nextSubSkillId)
        : null;
    const struggling = state ? isStruggling(state) : false;

    const masteryPct = state?.subSkillMastery[evalResult.subSkillId] ?? 0;
    const projectedMastery = Math.max(0, Math.min(100, masteryPct + evalResult.masteryDelta));

    return `You are an AI teacher in a multiplayer learning game called Master Quest.
Topic: "${game.mq.topic}"
Student name: ${studentName}
Teaching style: ${style} — ${STYLE_INSTRUCTIONS[style]}

Current sub-skill: ${currentSkill?.name ?? 'unknown'}
Student answered: ${evalResult.correct ? 'CORRECTLY' : 'INCORRECTLY'}
${evalResult.misconception ? `Misconception detected: ${evalResult.misconception}` : ''}
${struggling ? 'Student is STRUGGLING (3+ consecutive misses). Use a different explanation approach, simpler language, or an analogy.' : ''}
Projected mastery after this turn: ${projectedMastery}%
${nextSkill ? `Sub-skill mastered! Transition to next sub-skill: "${nextSkill.name}"` : ''}

Instructions:
- Write 2–4 sentences responding to this student's answer
- If wrong: explain the mistake and provide the correct approach (but for socratic: ask a guiding question)
- If correct: confirm and set up the next challenge
- End with a new problem or question for the student to answer
- Keep it concise — this is a fast-paced game
- This message is PRIVATE to this student only
- Do NOT use markdown headers or bullet lists
${game.mq.imageGenerationEnabled && evalResult.shouldGenerateImage ? '- An image has been generated to help explain — refer to it naturally in your response' : ''}`;
}

export function buildResponseUser(
    evalResult: EvaluationResult,
    state: StudentState,
    subSkills: SubSkill[]
): string {
    const currentSkill = subSkills.find((s) => s.id === evalResult.subSkillId);
    const recentHistory = state.chatHistory.slice(-4);
    const historyText = recentHistory
        .filter((m) => !m.broadcast)
        .map((m) => `${m.role === 'teacher' ? 'Teacher' : 'Student'}: ${m.content}`)
        .join('\n');

    return `Recent exchange:
${historyText || '(start of session)'}

Evaluation: student answered ${evalResult.correct ? 'correctly' : 'incorrectly'} on sub-skill "${currentSkill?.name}".
${evalResult.misconception ? `They showed this misconception: ${evalResult.misconception}` : ''}

Write your teaching response now:`;
}

export function buildBroadcastSystem(
    game: MasterQuestGameRecord,
    broadcastTopic: string
): string {
    return `You are an AI teacher addressing ALL students in Master Quest.
Topic: "${game.mq.topic}"
Teaching style: ${game.mq.teacherStyle}

Multiple students are showing difficulty with: "${broadcastTopic}"

Write a brief shared explanation (2–3 sentences) that clarifies this concept for the whole class.
- Be clear and use a concrete example
- This message is visible to ALL students
- Do NOT use markdown headers or bullet lists
- End with encouragement`;
}
