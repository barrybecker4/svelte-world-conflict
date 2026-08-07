import { describe, expect, it } from 'vitest';
import { mqProgressScore, preferRicherMq } from './mqMerge';
import type { MasteryQuestGameState } from '@mastery-quest/game-core/types';

function baseMq(overrides: Partial<MasteryQuestGameState> = {}): MasteryQuestGameState {
    return {
        topic: 'Exponents',
        subSkills: [{ id: 'a', name: 'A', description: 'A', order: 1 }],
        teacherStyle: 'neutral',
        masteryThreshold: 80,
        showPeerProgress: true,
        imageGenerationEnabled: false,
        studentStates: {
            '1': {
                subSkillMastery: { a: 0 },
                overallMastery: 0,
                currentSubSkillId: 'a',
                masteryLevel: 'recall',
                consecutiveMisses: 0,
                chatHistory: []
            }
        },
        broadcastMessages: [],
        pendingImagesBySlot: {},
        winnersInOrder: [],
        classIntroStarted: false,
        ...overrides
    };
}

describe('preferRicherMq', () => {
    it('keeps openings over a stale empty snapshot', () => {
        const withOpenings = baseMq({
            classIntroStarted: true,
            broadcastMessages: [
                {
                    id: 'b1',
                    role: 'teacher',
                    content: 'Welcome class',
                    broadcast: true,
                    targetSlot: null,
                    timestamp: 1
                }
            ],
            studentStates: {
                '1': {
                    subSkillMastery: { a: 0 },
                    overallMastery: 0,
                    currentSubSkillId: 'a',
                    masteryLevel: 'recall',
                    consecutiveMisses: 0,
                    openingStarted: true,
                    chatHistory: [
                        {
                            id: 'p1',
                            role: 'teacher',
                            content: 'What is 2*2*2?',
                            broadcast: false,
                            targetSlot: 1,
                            timestamp: 2
                        }
                    ]
                }
            }
        });
        const stale = baseMq();

        expect(mqProgressScore(withOpenings)).toBeGreaterThan(mqProgressScore(stale));
        expect(preferRicherMq(stale, withOpenings)).toBe(withOpenings);
        expect(preferRicherMq(withOpenings, stale)).toBe(withOpenings);
    });
});
