import { describe, it, expect } from 'vitest';
import {
    buildMacroHintsForOutcome,
    buildPolicyAftermathParts,
    buildPolicyAftermathSummary,
    formatPolicyAftermathSummary,
    getPolicyResolvedAftermathCardFields,
    MAX_POLICY_AFTERMATH_SUMMARY_CHARS
} from '../policyAftermath';
import type { PolicyQuestion } from '#lib/game/types/policy.js';
import { POLICY_QUESTIONS_PROTO_AGI } from '../questions/data/proto_agi';
import { POLICY_QUESTIONS_AGI } from '../questions/data/agi';

describe('buildMacroHintsForOutcome', () => {
    it('sorts by absolute value and caps at three, deduping descriptions', () => {
        const q = POLICY_QUESTIONS_PROTO_AGI.find(x => x.id === 'ai_legal_personhood');
        expect(q).toBeDefined();
        const hints = buildMacroHintsForOutcome(q!, 'yes');
        expect(hints).toEqual([
            "AI's use bitcoin for transactions",
            'Faster AI integration',
            'Personhood clarifies incentives for broad automation R&D'
        ]);
    });
});

describe('buildPolicyAftermathParts', () => {
    it('ties proto AGI personhood yes to macro hints and AI tailwind', () => {
        const q = POLICY_QUESTIONS_PROTO_AGI.find(x => x.id === 'ai_legal_personhood')!;
        const parts = buildPolicyAftermathParts(q, 'yes');
        expect(parts.consequence).toContain('social unrest');
        expect(parts.macroHints).toHaveLength(3);
        expect(parts.aftermathIndustryLine).toContain('Tailwinds');
        expect(parts.aftermathIndustryLine).toContain('AI & Machine Learning');
    });

    it('uses industryBenefitNo as tailwinds when outcome is no (kill_sentient_ai)', () => {
        const q = POLICY_QUESTIONS_AGI.find(x => x.id === 'kill_sentient_ai')!;
        const parts = buildPolicyAftermathParts(q, 'no');
        expect(parts.aftermathIndustryLine).toContain('Tailwinds');
        expect(parts.aftermathIndustryLine).toContain('AI & Machine Learning');
    });

    it('includes TAM clause for industries not already listed as benefit', () => {
        const q: PolicyQuestion = {
            id: 'tam_only',
            milestoneId: 'm',
            questionText: 'Q?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [{ macroField: 'gdpGrowthRate', type: 'macro_delta', value: 0.01, description: 'Growth' }],
            effectsNo: [],
            industryTamEffectsYes: [{ target: 'energy', factor: 1.1 }]
        };
        const parts = buildPolicyAftermathParts(q, 'yes');
        expect(parts.aftermathIndustryLine).toContain('Energy');
        expect(parts.aftermathIndustryLine).toContain('larger addressable market');
    });
});

describe('formatPolicyAftermathSummary', () => {
    it('joins consequence, macro, and industries', () => {
        const s = formatPolicyAftermathSummary({
            consequence: 'Done.',
            macroHints: ['A', 'B'],
            aftermathIndustryLine: 'Tailwinds for X'
        });
        expect(s).toContain('Done.');
        expect(s).toContain('Macro: A; B.');
        expect(s).toContain('Industries: Tailwinds for X.');
    });

    it('does not double period when consequence already ends with punctuation', () => {
        const s = formatPolicyAftermathSummary({
            consequence: 'Outcome!',
            macroHints: [],
            aftermathIndustryLine: ''
        });
        expect(s).toBe('Outcome!');
    });

    it('truncates very long summaries', () => {
        const filler = 'word '.repeat(200);
        const s = formatPolicyAftermathSummary({
            consequence: filler,
            macroHints: ['x'.repeat(100)],
            aftermathIndustryLine: 'y'.repeat(100)
        });
        expect(s.length).toBeLessThanOrEqual(MAX_POLICY_AFTERMATH_SUMMARY_CHARS);
        expect(s.endsWith('…')).toBe(true);
    });
});

describe('buildPolicyAftermathSummary', () => {
    it('returns empty string when question has no narrative or hooks', () => {
        const q: PolicyQuestion = {
            id: 'empty',
            milestoneId: 'm',
            questionText: '?',
            baseProbability: 0.5,
            requirements: [],
            effectsYes: [],
            effectsNo: []
        };
        expect(buildPolicyAftermathSummary(q, 'yes')).toBe('');
    });
});

describe('getPolicyResolvedAftermathCardFields', () => {
    it('returns null when structured fields absent', () => {
        expect(getPolicyResolvedAftermathCardFields({ consequence: 'Only' })).toBeNull();
    });

    it('parses hints and industry line from event data', () => {
        const card = getPolicyResolvedAftermathCardFields({
            consequence: 'C',
            aftermathMacroHints: ['a', 'b'],
            aftermathIndustryLine: 'Tailwinds for Z'
        });
        expect(card).toEqual({
            consequence: 'C',
            hints: ['a', 'b'],
            industryLine: 'Tailwinds for Z',
            multiplierEffects: []
        });
    });
});
