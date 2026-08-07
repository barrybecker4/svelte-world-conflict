import { describe, expect, it } from 'vitest';
import { sanitizeEvaluationResult } from './sanitizeEvaluation';
import type { EvaluationResult } from './types';
import { extractLastTeacherQuestion } from '../prompts/evaluationPrompts';
import type { SubSkill, TeachingMessage } from '@mastery-quest/game-core/types';

const skills: SubSkill[] = [
    { id: 'compare', name: 'Comparing exponents', description: 'Compare values', order: 1 },
    { id: 'rules', name: 'Exponent rules', description: 'Multiply powers', order: 2 },
    { id: 'neg', name: 'Negative exponents', description: 'Negative powers', order: 3 }
];

function baseResult(overrides: Partial<EvaluationResult> = {}): EvaluationResult {
    return {
        correct: true,
        masteryDelta: 15,
        subSkillId: 'rules',
        triggerBroadcast: false,
        shouldGenerateImage: false,
        ...overrides
    };
}

describe('sanitizeEvaluationResult', () => {
    it('forces subSkillId to the current skill even if the LLM returns a prior skill', () => {
        const result = sanitizeEvaluationResult(baseResult({ subSkillId: 'compare', correct: false, masteryDelta: -5 }), {
            currentSubSkillId: 'rules',
            subSkills: skills,
            masteryThreshold: 80,
            currentMastery: 10,
            subSkillMastery: { compare: 80, rules: 10, neg: 0 },
            onlyClarifications: false
        });
        expect(result.subSkillId).toBe('rules');
        expect(result.masteryDelta).toBe(-5);
        expect(result.nextSubSkillId).toBeUndefined();
    });

    it('fixes correct=true with non-positive delta', () => {
        const result = sanitizeEvaluationResult(baseResult({ correct: true, masteryDelta: -5 }), {
            currentSubSkillId: 'rules',
            subSkills: skills,
            masteryThreshold: 80,
            currentMastery: 20,
            subSkillMastery: { compare: 80, rules: 20, neg: 0 },
            onlyClarifications: false
        });
        expect(result.correct).toBe(true);
        expect(result.masteryDelta).toBe(15);
    });

    it('fixes correct=false with positive delta', () => {
        const result = sanitizeEvaluationResult(baseResult({ correct: false, masteryDelta: 20 }), {
            currentSubSkillId: 'rules',
            subSkills: skills,
            masteryThreshold: 80,
            currentMastery: 20,
            subSkillMastery: { compare: 80, rules: 20, neg: 0 },
            onlyClarifications: false
        });
        expect(result.correct).toBe(false);
        expect(result.masteryDelta).toBe(-5);
    });

    it('sets nextSubSkillId when this turn crosses the mastery threshold', () => {
        const result = sanitizeEvaluationResult(baseResult({ correct: true, masteryDelta: 15 }), {
            currentSubSkillId: 'rules',
            subSkills: skills,
            masteryThreshold: 80,
            currentMastery: 70,
            subSkillMastery: { compare: 80, rules: 70, neg: 0 },
            onlyClarifications: false
        });
        expect(result.nextSubSkillId).toBe('neg');
    });

    it('clears a spurious nextSubSkillId when below threshold', () => {
        const result = sanitizeEvaluationResult(
            baseResult({ correct: true, masteryDelta: 10, nextSubSkillId: 'neg' }),
            {
                currentSubSkillId: 'rules',
                subSkills: skills,
                masteryThreshold: 80,
                currentMastery: 20,
                subSkillMastery: { compare: 80, rules: 20, neg: 0 },
                onlyClarifications: false
            }
        );
        expect(result.nextSubSkillId).toBeUndefined();
    });

    it('zeros mastery changes for clarification-only turns', () => {
        const result = sanitizeEvaluationResult(
            baseResult({ correct: true, masteryDelta: 20, nextSubSkillId: 'neg', triggerBroadcast: true }),
            {
                currentSubSkillId: 'rules',
                subSkills: skills,
                masteryThreshold: 80,
                currentMastery: 70,
                subSkillMastery: { compare: 80, rules: 70, neg: 0 },
                onlyClarifications: true
            }
        );
        expect(result.correct).toBe(false);
        expect(result.masteryDelta).toBe(0);
        expect(result.triggerBroadcast).toBe(false);
        expect(result.nextSubSkillId).toBeUndefined();
        expect(result.subSkillId).toBe('rules');
    });

    it('strips concept images that would require garbled math notation', () => {
        const result = sanitizeEvaluationResult(
            baseResult({
                shouldGenerateImage: true,
                imagePrompt: 'diagram of fraction exponents showing 4^(1/2) = 2'
            }),
            {
                currentSubSkillId: 'rules',
                subSkills: skills,
                masteryThreshold: 80,
                currentMastery: 20,
                subSkillMastery: { compare: 80, rules: 20, neg: 0 },
                onlyClarifications: false
            }
        );
        expect(result.shouldGenerateImage).toBe(false);
        expect(result.imagePrompt).toBeUndefined();
    });
});

describe('extractLastTeacherQuestion', () => {
    it('returns the latest private teacher message', () => {
        const history: TeachingMessage[] = [
            {
                id: '1',
                role: 'teacher',
                content: 'What is 2^5 compared to 3^4?',
                broadcast: false,
                targetSlot: 0,
                timestamp: 1
            },
            {
                id: '2',
                role: 'student',
                content: '32',
                broadcast: false,
                targetSlot: 0,
                timestamp: 2
            },
            {
                id: '3',
                role: 'teacher',
                content: 'What is the result of multiplying 2^3 and 2^4?',
                broadcast: false,
                targetSlot: 0,
                timestamp: 3
            }
        ];
        expect(extractLastTeacherQuestion(history)).toBe(
            'What is the result of multiplying 2^3 and 2^4?'
        );
    });

    it('falls back to broadcast when no private teacher message exists', () => {
        expect(
            extractLastTeacherQuestion([], [{ content: 'Welcome! What is 3 + 5?' }])
        ).toBe('Welcome! What is 3 + 5?');
    });
});
