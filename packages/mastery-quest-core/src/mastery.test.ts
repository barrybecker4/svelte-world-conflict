import { describe, expect, it } from 'vitest';
import { applyMasteryDelta, deriveOverallMastery } from './mastery';
import type { StudentState, SubSkill } from './types';

const subSkills: SubSkill[] = [
    { id: 'a', name: 'A', description: 'Skill A', order: 1 },
    { id: 'b', name: 'B', description: 'Skill B', order: 2 }
];

describe('mastery', () => {
    it('deriveOverallMastery averages sub-skill scores', () => {
        const state: StudentState = {
            subSkillMastery: { a: 80, b: 60 },
            overallMastery: 0,
            currentSubSkillId: 'a',
            masteryLevel: 'recall',
            consecutiveMisses: 0,
            chatHistory: []
        };
        expect(deriveOverallMastery(state, subSkills)).toBe(70);
    });

    it('applyMasteryDelta clamps scores and updates overall mastery', () => {
        const state: StudentState = {
            subSkillMastery: { a: 90, b: 0 },
            overallMastery: 45,
            currentSubSkillId: 'a',
            masteryLevel: 'recall',
            consecutiveMisses: 0,
            chatHistory: []
        };
        applyMasteryDelta(state, 'a', 20, subSkills);
        expect(state.subSkillMastery.a).toBe(100);
        expect(state.overallMastery).toBe(50);
        expect(state.consecutiveMisses).toBe(0);
    });
});
