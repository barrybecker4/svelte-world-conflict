import { describe, it, expect } from 'vitest';
import { BLACK_SWAN_EVENTS } from '../definitions';
import type { BlackSwanEvent, GameState } from '../../types';
import { effectiveExclusiveCascadeWeight, filterEligibleCascadeTriggers } from '../eventCascades';

function stateWithPolicies(policies: Record<string, 'yes' | 'no'>): GameState {
    const policyDecisions = new Map(Object.entries(policies).map(([id, outcome]) => [id, { outcome }]));
    return {
        config: { negativeOutcomeBias: 1 } as GameState['config'],
        macro: {
            policyDecisions,
            policyOutcomeLedger: new Map(Object.entries(policies)),
            achievedMilestones: ['agi']
        }
    } as unknown as GameState;
}

describe('cascade trigger policy gating and weights', () => {
    const aiWorld = BLACK_SWAN_EVENTS.find(e => e.id === 'ai_world_government') as BlackSwanEvent;

    it('filters hedonic surveillance trigger when tech_read_thoughts is yes (regulated)', () => {
        const triggers = aiWorld.cascadeTriggers;
        const hedonic = BLACK_SWAN_EVENTS.find(e => e.id === 'hedonic_ai_dystopia');
        if (!hedonic) throw new Error('missing hedonic');
        const withSurv = hedonic.cascadeTriggers.find(t => t.targetEvent === 'surveillance_total_state');
        if (!withSurv?.requiresAllPolicies) throw new Error('expected requiresAllPolicies on surveillance cascade');
        const eligibleRegulated = filterEligibleCascadeTriggers(
            [withSurv],
            stateWithPolicies({ tech_read_thoughts: 'yes' })
        );
        expect(eligibleRegulated).toHaveLength(0);
        const eligibleUnregulated = filterEligibleCascadeTriggers(
            [withSurv],
            stateWithPolicies({ tech_read_thoughts: 'no' })
        );
        expect(eligibleUnregulated).toHaveLength(1);
    });

    it('increases benevolent branch weight when ai_alignment is yes', () => {
        const benevolentTrigger = aiWorld.cascadeTriggers.find(t => t.targetEvent === 'benevolent_ai_utopia');
        if (!benevolentTrigger) throw new Error('missing benevolent trigger');
        const wNo = effectiveExclusiveCascadeWeight(aiWorld, benevolentTrigger, stateWithPolicies({}));
        const wAlign = effectiveExclusiveCascadeWeight(
            aiWorld,
            benevolentTrigger,
            stateWithPolicies({ ai_alignment: 'yes' })
        );
        expect(wAlign).toBeGreaterThan(wNo);
    });
});
