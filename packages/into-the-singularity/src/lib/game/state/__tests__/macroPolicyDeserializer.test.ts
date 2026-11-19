import { describe, it, expect } from 'vitest';
import { deserializeMacroPolicyState } from '../macroPolicyDeserializer';
import { deserializeMacroState } from '../gameStateDeserializerMacro';
import type { PolicyDecision } from '#lib/game/types.js';

function minimalMacroPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        initialStockIndex: 5000,
        globalGdp: 100_000_000_000_000,
        assetPrices: { bitcoin: 50_000, stockIndex: 5000, gold: 2000, bondIndex: 100, realEstate: 100 },
        ...overrides
    };
}

const sampleDecision: PolicyDecision = {
    questionId: 'q1',
    outcome: 'yes',
    effectiveProbability: 0.5,
    resolvedAt: new Date('2030-01-01'),
    votes: {}
};

describe('deserializeMacroPolicyState', () => {
    it('preserves policyDecisions when input is already a Map', () => {
        const decisions = new Map<string, PolicyDecision>([['q1', sampleDecision]]);
        const raw = { policyDecisions: decisions };
        const result = deserializeMacroPolicyState(raw);
        expect(result.policyDecisions.size).toBe(1);
        expect(result.policyDecisions.get('q1')).toEqual(sampleDecision);
        expect(result.policyDecisions).not.toBe(decisions);
    });

    it('converts plain object policyDecisions to Map', () => {
        const raw = { policyDecisions: { q1: sampleDecision } };
        const result = deserializeMacroPolicyState(raw);
        expect(result.policyDecisions.get('q1')).toEqual(sampleDecision);
    });

    it('uses empty Map when policyDecisions absent', () => {
        expect(deserializeMacroPolicyState({}).policyDecisions.size).toBe(0);
    });
});

describe('deserializeMacroState policyDecisions Map', () => {
    it('keeps Map-based policyDecisions through macro deserialization', () => {
        const decisions = new Map<string, PolicyDecision>([['historic_q', sampleDecision]]);
        const raw = minimalMacroPayload({ policyDecisions: decisions });
        const macro = deserializeMacroState(raw as any);
        expect(macro.policyDecisions.get('historic_q')).toEqual(sampleDecision);
        expect(macro.resolvedPolicyQuestionIds).toBeDefined();
        expect(macro.resolvedPolicyQuestionIds!.has('historic_q')).toBe(true);
    });
});
