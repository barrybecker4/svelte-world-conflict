import { describe, it, expect } from 'vitest';
import { getContextProbabilityMultiplier } from '../eventContextProbabilityModifiers';
import { BLACK_SWAN_EVENTS } from '../eventCatalog';
import type { GameState } from '../../types';

function stateWithPolicyOutcomes(
    policyOutcomes: Record<string, 'yes' | 'no'>
): GameState {
    return {
        macro: {
            politicalStability: 0.8,
            achievedMilestones: [],
            occurredEventIds: [],
            regulatoryEnvironment: { ai_ml: 0.5, robotics: 0.5, biotech: 0.5, energy: 0.5, finance: 0.5, semiconductors: 0.5, consumer_tech: 0.5, defense: 0.5 },
            fiatConfidence: 0.95,
            bitcoinAdoption: 5,
            policyDecisions: new Map(
                Object.entries(policyOutcomes).map(([decisionId, outcome]) => [decisionId, { outcome }])
            )
        }
    } as unknown as GameState;
}

describe('getContextProbabilityMultiplier - ai_takeover policy guardrails', () => {
    const aiTakeover = BLACK_SWAN_EVENTS.find(e => e.id === 'ai_takeover');
    if (!aiTakeover) throw new Error('ai_takeover event missing');

    it('reduces takeover probability progressively as aligned policy answers accumulate', () => {
        const baseline = getContextProbabilityMultiplier(aiTakeover, stateWithPolicyOutcomes({}));
        const one = getContextProbabilityMultiplier(
            aiTakeover,
            stateWithPolicyOutcomes({ ai_political_office: 'no' })
        );
        const two = getContextProbabilityMultiplier(
            aiTakeover,
            stateWithPolicyOutcomes({
                ai_political_office: 'no',
                ai_ethical_lethal_decisions: 'no'
            })
        );
        const four = getContextProbabilityMultiplier(
            aiTakeover,
            stateWithPolicyOutcomes({
                ai_political_office: 'no',
                ai_ethical_lethal_decisions: 'no',
                ai_global_limits: 'yes',
                ai_alignment: 'yes'
            })
        );

        expect(one).toBeLessThan(baseline);
        expect(two).toBeLessThan(one);
        expect(four).toBeLessThan(two);
    });
});

