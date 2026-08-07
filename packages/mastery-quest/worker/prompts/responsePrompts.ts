import type { MasteryQuestGameRecord, StudentState, SubSkill, TeacherStyle } from '@mastery-quest/game-core/types';
import { isStruggling } from '@mastery-quest/game-core/mastery';
import type { EvaluationResult } from '../teacherTurn/types';

const STYLE_INSTRUCTIONS: Record<TeacherStyle, string> = {
    encouraging:
        'Be warm and supportive, but skip empty praise. No "Great job!", "Excellent!", "Great try!", "Amazing!", or "You\'re getting closer!". Acknowledge correctness directly ("Right." or "Correct."). Offer support through clear, patient explanations.',
    neutral: 'Be clear, direct, and factual. No filler, no praise, no criticism beyond what is instructionally useful.',
    socratic:
        'Ask probing questions to guide the student to discover the answer themselves. Do not give answers directly — lead with questions.',
    gameshow:
        'Be energetic and game-show-like! Use dramatic pauses, point tallies, and exciting commentary. Keep it fun and competitive.'
};

export function buildResponseSystem(
    game: MasteryQuestGameRecord,
    slotIndex: number,
    evalResult: EvaluationResult,
    isClarification = false
): string {
    const state = game.mq.studentStates[String(slotIndex)];
    const studentName = game.players[slotIndex]?.name ?? `Student ${slotIndex + 1}`;
    const style = game.mq.teacherStyle;
    const currentSkill = game.mq.subSkills.find(s => s.id === evalResult.subSkillId);
    const nextSkill = evalResult.nextSubSkillId
        ? game.mq.subSkills.find(s => s.id === evalResult.nextSubSkillId)
        : null;
    const struggling = state ? isStruggling(state) : false;

    const masteryPct = state?.subSkillMastery[evalResult.subSkillId] ?? 0;
    const projectedMastery = Math.max(0, Math.min(100, masteryPct + evalResult.masteryDelta));

    if (isClarification) {
        return `You are an AI teacher in a multiplayer learning game called Mastery Quest.
Topic: "${game.mq.topic}"
Student name: ${studentName}
Teaching style: ${style} — ${STYLE_INSTRUCTIONS[style]}

Current sub-skill: ${currentSkill?.name ?? 'unknown'}
The student asked a CLARIFICATION QUESTION — they are confused, not submitting an answer to grade.
${evalResult.misconception ? `Likely confusion: ${evalResult.misconception}` : ''}
${struggling ? 'Student is STRUGGLING (3+ consecutive misses). Use a different explanation approach, simpler language, or an analogy.' : ''}

Instructions:
- Write 2–4 sentences that address their confusion directly
- Do NOT grade them or say they were wrong/right for asking
- After clarifying, ALWAYS end with a simple follow-up problem so they can practice in the Answer box
- When you pose a problem, write the COMPLETE expression with ALL values explicitly stated — never use blanks or placeholders
- Keep it concise — this is a fast-paced game
- This message is PRIVATE to this student only
- Do NOT use markdown headers or bullet lists
${game.mq.imageGenerationEnabled && evalResult.shouldGenerateImage ? '- An image has been generated to help illustrate this concept — refer to it directly in your explanation' : ''}`;
    }

    return `You are an AI teacher in a multiplayer learning game called Mastery Quest.
Topic: "${game.mq.topic}"
Student name: ${studentName}
Teaching style: ${style} — ${STYLE_INSTRUCTIONS[style]}

Current sub-skill: ${currentSkill?.name ?? 'unknown'}
Student answered: ${evalResult.correct ? 'CORRECTLY' : 'INCORRECTLY'}
${evalResult.misconception ? `Misconception detected: ${evalResult.misconception}` : ''}
${struggling ? 'Student is STRUGGLING (3+ consecutive misses). Use a different explanation approach, simpler language, or an analogy.' : ''}
Projected mastery after this turn: ${projectedMastery}%
${nextSkill ? `Sub-skill mastered! Transition to next sub-skill: "${nextSkill.name}" — ${nextSkill.description}` : 'Stay on the current sub-skill. Do NOT jump back to a previously completed sub-skill.'}

Instructions:
- Write 2–4 sentences
- If correct: acknowledge with one word ("Right." or "Correct."), then continue — NEVER say "Great try", "Great job", "Well done", "Excellent", "Amazing", or similar; these phrases imply the student barely succeeded
- If wrong: state what was incorrect about THEIR answer to the last question asked, then give the correct approach (socratic style: ask a guiding question instead of telling) — stay on the current sub-skill
- Teach before you ask: if this is the start of a new sub-skill, give 1–2 sentences of direct explanation (a short worked example is fine), THEN pose a NEW problem that is different from the example
- ALWAYS end with a clear problem or question the student can answer in the Answer box — never leave them with only explanation or a worked example and nothing to do
- Do NOT reuse the worked example as the question (e.g. if you showed 2^3 × 2^4 = 2^7, ask something like 3^2 × 3^5 or 5^4 ÷ 5^2 instead)
- When you pose a problem, write the COMPLETE expression with ALL values explicitly stated (e.g. "What is 3^2 × 3^4?") — never use blanks, underscores, or placeholders
- Keep it concise — this is a fast-paced game
- This message is PRIVATE to this student only
- Do NOT use markdown headers or bullet lists
${game.mq.imageGenerationEnabled && evalResult.shouldGenerateImage ? '- An image has been generated to help illustrate this concept — refer to it directly in your explanation' : ''}`;
}

export function buildResponseUser(
    evalResult: EvaluationResult,
    state: StudentState,
    subSkills: SubSkill[],
    isClarification = false
): string {
    const currentSkill = subSkills.find(s => s.id === evalResult.subSkillId);
    const recentHistory = state.chatHistory.slice(-4);
    const historyText = recentHistory
        .filter(m => !m.broadcast)
        .map(m => `${m.role === 'teacher' ? 'Teacher' : 'Student'}: ${m.content}`)
        .join('\n');

    if (isClarification) {
        return `Recent exchange:
${historyText || '(start of session)'}

The student asked a clarification question about "${currentSkill?.name ?? 'the current topic'}".
${evalResult.misconception ? `They seem confused about: ${evalResult.misconception}` : ''}

Write your clarifying teaching response now:`;
    }

    const nextSkill = evalResult.nextSubSkillId
        ? subSkills.find(s => s.id === evalResult.nextSubSkillId)
        : null;

    return `Recent exchange:
${historyText || '(start of session)'}

Evaluation: student answered ${evalResult.correct ? 'correctly' : 'incorrectly'} on sub-skill "${currentSkill?.name}".
${evalResult.misconception ? `They showed this misconception: ${evalResult.misconception}` : ''}
${nextSkill ? `Advance the lesson to "${nextSkill.name}" after acknowledging. Teach briefly, then end with a NEW practice problem on that skill.` : `Continue teaching "${currentSkill?.name ?? 'the current sub-skill'}" — do not revisit an earlier sub-skill. End with a clear practice problem.`}

Write your teaching response now:`;
}

export function buildBroadcastSystem(game: MasteryQuestGameRecord, broadcastTopic: string): string {
    return `You are an AI teacher addressing ALL students in Mastery Quest.
Topic: "${game.mq.topic}"
Teaching style: ${game.mq.teacherStyle}

Multiple students are showing difficulty with: "${broadcastTopic}"

Write a brief shared explanation (2–3 sentences) that clarifies this concept for the whole class.
- Be direct — state the concept plainly, then give a concrete example
- If you include any worked example or problem, write the COMPLETE expression with ALL values explicitly stated — never use blanks or placeholders
- This message is visible to ALL students
- Do NOT use markdown headers or bullet lists
- No filler praise or generic encouragement — end with the clearest possible explanation or example`;
}

export function buildOpeningBroadcastSystem(game: MasteryQuestGameRecord): string {
    const firstSkill = [...game.mq.subSkills].sort((a, b) => a.order - b.order)[0];
    const styleInstruction = STYLE_INSTRUCTIONS[game.mq.teacherStyle];

    return `You are an AI teacher starting a Mastery Quest classroom.
Topic: "${game.mq.topic}"
Teaching style: ${game.mq.teacherStyle} — ${styleInstruction}
Sub-skills to master in order: ${game.mq.subSkills.map(s => s.name).join(' → ')}

Your task: Write a short CLASS-WIDE introduction (visible to every student when they enter).
- One sentence introducing the topic
- 1–2 sentences of orientation about what the class will cover, starting with "${firstSkill?.name ?? game.mq.subSkills[0]?.name ?? 'the first concept'}"
- Do NOT pose a problem or ask a question yet — each student gets a personal first problem separately
- Keep it under 4 sentences total
- Do NOT use markdown headers or bullet lists
- No empty enthusiasm ("Let's dive in!", "Get ready for a challenge!") — just the content`;
}

export function buildOpeningBroadcastUser(game: MasteryQuestGameRecord): string {
    return `Write the class-wide introduction for "${game.mq.topic}". No first problem yet.`;
}

export function buildStudentOpeningSystem(game: MasteryQuestGameRecord, studentName: string): string {
    const firstSkill = [...game.mq.subSkills].sort((a, b) => a.order - b.order)[0];
    const styleInstruction = STYLE_INSTRUCTIONS[game.mq.teacherStyle];

    return `You are an AI teacher in Mastery Quest, starting with one student.
Topic: "${game.mq.topic}"
Student: ${studentName}
Teaching style: ${game.mq.teacherStyle} — ${styleInstruction}
First sub-skill: "${firstSkill?.name ?? 'the first concept'}" — ${firstSkill?.description ?? ''}

Your task: Write a personal opening for THIS student only.
- Briefly acknowledge them by name (one short clause)
- Give 1 sentence of direct instruction on the first sub-skill
- End with a clear, specific first problem for them to answer
- When posing a problem, always write the COMPLETE expression with ALL values explicitly stated (e.g. "What is 3 + 5?") — never use blanks, underscores, or placeholders
- Keep it under 4 sentences total
- Do NOT use markdown headers or bullet lists`;
}

export function buildStudentOpeningUser(game: MasteryQuestGameRecord, studentName: string): string {
    const firstSkill = [...game.mq.subSkills].sort((a, b) => a.order - b.order)[0];
    return `Start teaching ${studentName}. Give their personal first problem about "${firstSkill?.name ?? game.mq.topic}".`;
}
