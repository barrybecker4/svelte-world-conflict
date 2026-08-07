import { describe, expect, it } from 'vitest';
import {
    applyMasteryDelta,
    areAllSubSkillsMastered,
    deriveOverallMastery,
    isOverallMastered
} from './mastery';
import type { StudentState, SubSkill } from './types';

const subSkills: SubSkill[] = [
    { id: 'a', name: 'A', description: 'Skill A', order: 1 },
    { id: 'b', name: 'B', description: 'Skill B', order: 2 }
];

const sevenSkills: SubSkill[] = [
    { id: '1', name: '1', description: '', order: 1 },
    { id: '2', name: '2', description: '', order: 2 },
    { id: '3', name: '3', description: '', order: 3 },
    { id: '4', name: '4', description: '', order: 4 },
    { id: '5', name: '5', description: '', order: 5 },
    { id: '6', name: '6', description: '', order: 6 },
    { id: '7', name: '7', description: '', order: 7 }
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

    it('does not count overall mastery from mean alone when a skill is unfinished', () => {
        // Six skills at 100% and one at 23% → mean ≈ 89%, but topic is not mastered.
        const mastery: Record<string, number> = {
            '1': 100,
            '2': 100,
            '3': 100,
            '4': 100,
            '5': 100,
            '6': 100,
            '7': 23
        };
        const state: StudentState = {
            subSkillMastery: mastery,
            overallMastery: deriveOverallMastery(
                {
                    subSkillMastery: mastery,
                    overallMastery: 0,
                    currentSubSkillId: '7',
                    masteryLevel: 'recall',
                    consecutiveMisses: 0,
                    chatHistory: []
                },
                sevenSkills
            ),
            currentSubSkillId: '7',
            masteryLevel: 'recall',
            consecutiveMisses: 0,
            chatHistory: []
        };
        expect(state.overallMastery).toBe(89);
        expect(areAllSubSkillsMastered(state, sevenSkills, 80)).toBe(false);
        expect(isOverallMastered(state, sevenSkills, 80)).toBe(false);
    });

    it('counts overall mastery once every sub-skill meets the threshold', () => {
        const mastery: Record<string, number> = {
            '1': 80,
            '2': 85,
            '3': 90,
            '4': 80,
            '5': 95,
            '6': 100,
            '7': 80
        };
        const state: StudentState = {
            subSkillMastery: mastery,
            overallMastery: 87,
            currentSubSkillId: '7',
            masteryLevel: 'recall',
            consecutiveMisses: 0,
            chatHistory: []
        };
        expect(isOverallMastered(state, sevenSkills, 80)).toBe(true);
    });
});
