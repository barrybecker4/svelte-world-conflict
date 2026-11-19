import { describe, it, expect } from 'vitest';
import type { Company, GameState } from '#lib/game/types.js';
import {
    rollAiSafetyIncident,
    SAFETY_INCIDENT_BASE_WEEKLY_PROBABILITY,
    SAFETY_INCIDENT_BRAND_PENALTY_BASE,
    SAFETY_INCIDENT_FEAR_BUMP_BASE,
    SAFETY_INCIDENT_REGULATORY_TIGHTEN_BASE,
    SAFETY_INCIDENT_MIN_GLOBAL_AI_POPULATION
} from '../weekly/aiSafetyIncidents';

function makeMacro(overrides: Partial<GameState['macro']> = {}): GameState['macro'] {
    return {
        fearIndex: 20,
        regulatoryEnvironment: { ai_ml: 0.5 },
        globalAIPopulation: { total: SAFETY_INCIDENT_MIN_GLOBAL_AI_POPULATION + 1 },
        achievedMilestones: ['advanced_llms'],
        currentDate: new Date('2030-06-01'),
        ...overrides
    } as unknown as GameState['macro'];
}

function makeCompany(overrides: Partial<Company> = {}): Company {
    return {
        id: 'c1',
        name: 'Co',
        founderId: 'founder-1',
        industry: 'ai_ml',
        status: 'active',
        brandStrength: 50,
        safetyScore: 0,
        ...overrides
    } as unknown as Company;
}

function makeState(c: Company, macroOverrides: Partial<GameState['macro']> = {}): GameState {
    const map = new Map<string, Company>();
    map.set(c.id, c);
    return {
        companies: map,
        macro: makeMacro(macroOverrides),
        eventLog: [],
        currentDate: new Date('2030-06-01')
    } as unknown as GameState;
}

describe('rollAiSafetyIncident — gates / no-ops', () => {
    it('does not fire when company is not active', () => {
        const c = makeCompany({ status: 'bankrupt' });
        const state = makeState(c);
        const result = rollAiSafetyIncident(c, state, { randomSource: () => 0 });
        expect(result.fired).toBe(false);
        expect(state.eventLog).toHaveLength(0);
    });

    it('does not fire when AI context is not yet live (early game gate)', () => {
        const c = makeCompany();
        const state = makeState(c, {
            globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } },
            achievedMilestones: []
        });
        const result = rollAiSafetyIncident(c, state, { randomSource: () => 0 });
        expect(result.fired).toBe(false);
    });

    it('does not fire when roll exceeds threshold (above-base)', () => {
        const c = makeCompany();
        const state = makeState(c);
        const result = rollAiSafetyIncident(c, state, {
            randomSource: () => SAFETY_INCIDENT_BASE_WEEKLY_PROBABILITY * 2
        });
        expect(result.fired).toBe(false);
        expect(state.eventLog).toHaveLength(0);
    });
});

describe('rollAiSafetyIncident — fires + applies penalties', () => {
    it('fires at safetyScore=0, full severity penalties applied', () => {
        const c = makeCompany({ safetyScore: 0, brandStrength: 50 });
        const state = makeState(c);
        const fearBefore = state.macro!.fearIndex;
        const regBefore = state.macro!.regulatoryEnvironment.ai_ml;

        const result = rollAiSafetyIncident(c, state, { randomSource: () => 0 });

        expect(result.fired).toBe(true);
        expect(result.severityMultiplier).toBe(1.0);
        expect(c.brandStrength).toBe(50 - SAFETY_INCIDENT_BRAND_PENALTY_BASE);
        expect(state.macro!.fearIndex).toBe(fearBefore + SAFETY_INCIDENT_FEAR_BUMP_BASE);
        expect(state.macro!.regulatoryEnvironment.ai_ml).toBeCloseTo(
            regBefore + SAFETY_INCIDENT_REGULATORY_TIGHTEN_BASE,
            6
        );
        expect(state.eventLog).toHaveLength(1);
        expect(state.eventLog[0].type).toBe('ai_safety_incident');
    });

    it('high safetyScore reduces both probability threshold and severity', () => {
        const cLow = makeCompany({ safetyScore: 0 });
        const cHigh = makeCompany({ safetyScore: 100 });
        const stateLow = makeState(cLow);
        const stateHigh = makeState(cHigh);

        const rLow = rollAiSafetyIncident(cLow, stateLow, { randomSource: () => 0 });
        const rHigh = rollAiSafetyIncident(cHigh, stateHigh, { randomSource: () => 0 });

        expect(rLow.fired).toBe(true);
        expect(rHigh.fired).toBe(true);
        expect(rHigh.threshold!).toBeLessThan(rLow.threshold!);
        expect(rHigh.severityMultiplier!).toBeLessThan(rLow.severityMultiplier!);
        expect(rHigh.brandLoss!).toBeLessThan(rLow.brandLoss!);
    });

    it('no fire when roll is between high-safety threshold and low-safety threshold', () => {
        const cLow = makeCompany({ safetyScore: 0 });
        const cHigh = makeCompany({ safetyScore: 100 });
        const stateLow = makeState(cLow);
        const stateHigh = makeState(cHigh);

        const rollBetween = SAFETY_INCIDENT_BASE_WEEKLY_PROBABILITY * 0.5;

        const rLow = rollAiSafetyIncident(cLow, stateLow, { randomSource: () => rollBetween });
        const rHigh = rollAiSafetyIncident(cHigh, stateHigh, { randomSource: () => rollBetween });

        expect(rLow.fired).toBe(true);
        expect(rHigh.fired).toBe(false);
    });

    it('logs include severityMultiplier, brandLoss, fearBump and industry', () => {
        const c = makeCompany();
        const state = makeState(c);
        rollAiSafetyIncident(c, state, { randomSource: () => 0 });
        const ev = state.eventLog[0];
        const data = ev.data as Record<string, unknown>;
        expect(data.severityMultiplier).toBeDefined();
        expect(data.brandLoss).toBeDefined();
        expect(data.fearBump).toBeDefined();
        expect(data.industry).toBe('ai_ml');
    });

    it('clamps brandStrength at zero (does not go negative)', () => {
        const c = makeCompany({ brandStrength: 1 });
        const state = makeState(c);
        rollAiSafetyIncident(c, state, { randomSource: () => 0 });
        expect(c.brandStrength).toBe(0);
    });

    it('clamps regulatoryEnvironment[industry] at 1', () => {
        const c = makeCompany();
        const state = makeState(c, {
            regulatoryEnvironment: {
                ai_ml: 0.99,
                robotics: 0.5,
                biotech: 0.5,
                energy: 0.5,
                finance: 0.5,
                consumer_goods: 0.5,
                healthcare: 0.5,
                media: 0.5
            } as unknown as GameState['macro']['regulatoryEnvironment']
        });
        rollAiSafetyIncident(c, state, { randomSource: () => 0 });
        expect(state.macro!.regulatoryEnvironment.ai_ml).toBeLessThanOrEqual(1);
    });
});
