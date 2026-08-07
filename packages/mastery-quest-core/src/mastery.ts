import type { MasteryQuestGameRecord, MasteryQuestGameState, StudentState, SubSkill } from './types';

export const DEFAULT_MASTERY_THRESHOLD = 80;
export const STRUGGLE_THRESHOLD = 3;
export const DEBOUNCE_MS = 1500;

export function deriveOverallMastery(state: StudentState, subSkills: SubSkill[]): number {
    if (subSkills.length === 0) return 0;
    const total = subSkills.reduce((sum, sk) => sum + (state.subSkillMastery[sk.id] ?? 0), 0);
    return Math.round(total / subSkills.length);
}

export function applyMasteryDelta(state: StudentState, subSkillId: string, delta: number, subSkills: SubSkill[]): void {
    const current = state.subSkillMastery[subSkillId] ?? 0;
    state.subSkillMastery[subSkillId] = Math.max(0, Math.min(100, current + delta));
    state.overallMastery = deriveOverallMastery(state, subSkills);

    if (delta > 0) {
        state.consecutiveMisses = 0;
    } else if (delta < 0) {
        state.consecutiveMisses++;
    }
}

export function isSubSkillMastered(state: StudentState, subSkillId: string, threshold: number): boolean {
    return (state.subSkillMastery[subSkillId] ?? 0) >= threshold;
}

/** True when every sub-skill is at or above the classroom threshold (topic mastered). */
export function areAllSubSkillsMastered(state: StudentState, subSkills: SubSkill[], threshold: number): boolean {
    if (subSkills.length === 0) return false;
    return subSkills.every(sk => isSubSkillMastered(state, sk.id, threshold));
}

/**
 * Topic mastery: every sub-skill must meet the threshold.
 * Overall % (the mean) is still shown on the leaderboard, but winning requires
 * completing each skill — otherwise early 100%s can inflate the mean while a
 * later skill is unfinished, or the last skill can cap at 100% with no way to
 * raise a stuck overall %.
 */
export function isOverallMastered(state: StudentState, subSkills: SubSkill[], threshold: number): boolean {
    return areAllSubSkillsMastered(state, subSkills, threshold);
}

export function isStruggling(state: StudentState): boolean {
    return state.consecutiveMisses >= STRUGGLE_THRESHOLD;
}

export function getStudentSlotIndices(game: MasteryQuestGameRecord): number[] {
    return game.players.map(p => p.slotIndex).filter(i => (game.playerRoles[String(i)] ?? 'student') === 'student');
}

export function getObserverSlotIndices(game: MasteryQuestGameRecord): number[] {
    return game.players.map(p => p.slotIndex).filter(i => game.playerRoles[String(i)] === 'observer');
}

export function nextSubSkillForStudent(state: StudentState, subSkills: SubSkill[], threshold: number): SubSkill | null {
    const ordered = [...subSkills].sort((a, b) => a.order - b.order);
    return ordered.find(sk => !isSubSkillMastered(state, sk.id, threshold)) ?? null;
}

export function createInitialStudentState(subSkills: SubSkill[]): StudentState {
    const subSkillMastery: Record<string, number> = {};
    for (const sk of subSkills) {
        subSkillMastery[sk.id] = 0;
    }
    const firstSkill = [...subSkills].sort((a, b) => a.order - b.order)[0];
    return {
        subSkillMastery,
        overallMastery: 0,
        currentSubSkillId: firstSkill?.id ?? null,
        masteryLevel: 'recall',
        consecutiveMisses: 0,
        chatHistory: []
    };
}

export function getStrugglingSubSkillIds(state: StudentState): string[] {
    return Object.entries(state.subSkillMastery)
        .filter(() => isStruggling(state))
        .map(([id]) => id)
        .filter(id => id === state.currentSubSkillId);
}

export function markStudentMastered(mq: MasteryQuestGameState, slotIndex: number, now = Date.now()): void {
    const state = mq.studentStates[String(slotIndex)];
    if (!state || state.masteredAt) return;
    state.masteredAt = now;
    mq.winnersInOrder.push(slotIndex);
}
