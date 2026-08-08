import { describe, expect, it } from 'vitest';
import {
    applyMasteryDelta,
    areAllSubSkillsMastered,
    createInitialStudentState,
    deriveOverallMastery,
    getStrugglingSubSkillIds,
    isOverallMastered,
    isStruggling,
    markStudentMastered,
    nextSubSkillForStudent
} from './mastery';
import type { MasteryQuestGameState, StudentState, SubSkill } from './types';

const subSkills: SubSkill[] = [
    { id: 'a', name: 'A', description: 'Skill A', order: 1 },
    { id: 'b', name: 'B', description: 'Skill B', order: 2 }
];

const unorderedSkills: SubSkill[] = [
    { id: 'b', name: 'B', description: 'Skill B', order: 2 },
    { id: 'a', name: 'A', description: 'Skill A', order: 1 }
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

function blankState(overrides: Partial<StudentState> = {}): StudentState {
    return {
        subSkillMastery: { a: 0, b: 0 },
        overallMastery: 0,
        currentSubSkillId: 'a',
        masteryLevel: 'recall',
        consecutiveMisses: 0,
        chatHistory: [],
        ...overrides
    };
}

describe('mastery', () => {
    it('deriveOverallMastery averages sub-skill scores', () => {
        const state = blankState({ subSkillMastery: { a: 80, b: 60 } });
        expect(deriveOverallMastery(state, subSkills)).toBe(70);
    });

    it('applyMasteryDelta clamps scores and updates overall mastery', () => {
        const state = blankState({ subSkillMastery: { a: 90, b: 0 }, overallMastery: 45 });
        applyMasteryDelta(state, 'a', 20, subSkills);
        expect(state.subSkillMastery.a).toBe(100);
        expect(state.overallMastery).toBe(50);
        expect(state.consecutiveMisses).toBe(0);
    });

    it('tracks consecutive misses on negative delta, resets on positive, ignores zero', () => {
        const state = blankState();
        applyMasteryDelta(state, 'a', -5, subSkills);
        applyMasteryDelta(state, 'a', -5, subSkills);
        expect(state.consecutiveMisses).toBe(2);
        applyMasteryDelta(state, 'a', 0, subSkills);
        expect(state.consecutiveMisses).toBe(2);
        applyMasteryDelta(state, 'a', 5, subSkills);
        expect(state.consecutiveMisses).toBe(0);
    });

    it('does not count overall mastery from mean alone when a skill is unfinished', () => {
        const mastery: Record<string, number> = {
            '1': 100,
            '2': 100,
            '3': 100,
            '4': 100,
            '5': 100,
            '6': 100,
            '7': 23
        };
        const state = blankState({
            subSkillMastery: mastery,
            overallMastery: deriveOverallMastery(blankState({ subSkillMastery: mastery }), sevenSkills),
            currentSubSkillId: '7'
        });
        expect(state.overallMastery).toBe(89);
        expect(areAllSubSkillsMastered(state, sevenSkills, 80)).toBe(false);
        expect(isOverallMastered(state, sevenSkills, 80)).toBe(false);
    });

    it('counts overall mastery once every sub-skill meets the threshold', () => {
        const state = blankState({
            subSkillMastery: {
                '1': 80,
                '2': 85,
                '3': 90,
                '4': 80,
                '5': 95,
                '6': 100,
                '7': 80
            },
            overallMastery: 87,
            currentSubSkillId: '7'
        });
        expect(isOverallMastered(state, sevenSkills, 80)).toBe(true);
    });

    it('createInitialStudentState and nextSubSkillForStudent respect order', () => {
        const initial = createInitialStudentState(unorderedSkills);
        expect(initial.currentSubSkillId).toBe('a');
        expect(initial.subSkillMastery).toEqual({ a: 0, b: 0 });

        const mid = blankState({ subSkillMastery: { a: 80, b: 0 }, currentSubSkillId: 'a' });
        expect(nextSubSkillForStudent(mid, unorderedSkills, 80)?.id).toBe('b');
        mid.subSkillMastery.b = 80;
        expect(nextSubSkillForStudent(mid, unorderedSkills, 80)).toBeNull();
    });

    it('isStruggling and getStrugglingSubSkillIds use current skill only', () => {
        const calm = blankState({ consecutiveMisses: 2 });
        expect(isStruggling(calm)).toBe(false);
        expect(getStrugglingSubSkillIds(calm)).toEqual([]);

        const struggling = blankState({ consecutiveMisses: 3, currentSubSkillId: 'b' });
        expect(isStruggling(struggling)).toBe(true);
        expect(getStrugglingSubSkillIds(struggling)).toEqual(['b']);

        const noSkill = blankState({ consecutiveMisses: 5, currentSubSkillId: null });
        expect(getStrugglingSubSkillIds(noSkill)).toEqual([]);
    });

    it('markStudentMastered records first win only', () => {
        const mq: MasteryQuestGameState = {
            topic: 't',
            subSkills,
            teacherStyle: 'neutral',
            masteryThreshold: 80,
            showPeerProgress: true,
            imageGenerationEnabled: false,
            studentStates: { '3': blankState() },
            broadcastMessages: [],
            pendingImagesBySlot: {},
            winnersInOrder: []
        };
        markStudentMastered(mq, 3, 1000);
        markStudentMastered(mq, 3, 2000);
        expect(mq.studentStates['3']!.masteredAt).toBe(1000);
        expect(mq.winnersInOrder).toEqual([3]);
    });
});
