import { describe, it, expect } from 'vitest';
import {
    calculateTechBias,
    calculateWealthChangeRate,
    calculateEffectiveQuarterlyGrowthFactor,
    calculateFundamentalSentiment,
    sumFiatConfidenceFromEvents,
    sumGdpChangeFromActiveEvents
} from '../macroIndicatorsCalculations';
import type { ActiveEvent } from '../../types/events';
import { createMacroState } from './helpers/macroTestUtils';

function minimalMacro(overrides: Parameters<typeof createMacroState>[0] = {}) {
    return createMacroState({
        gdpGrowthRate: 0.03,
        inflationRate: 0.03,
        interestRate: 0.05,
        expectedInterestRate: 0.05,
        unemploymentRate: 0.05,
        fearIndex: 20,
        ...overrides
    });
}

describe('calculateTechBias', () => {
    it('returns zero tech bias and -0.05 floor with no milestones or years', () => {
        const macro = minimalMacro({ achievedMilestones: [], yearsElapsed: 0 });
        const { techBias, minGrowthFloor } = calculateTechBias(macro);
        expect(techBias).toBe(0);
        expect(minGrowthFloor).toBe(-0.05);
    });

    it('increases tech bias with milestones', () => {
        const none = calculateTechBias(minimalMacro({ achievedMilestones: [] }));
        const three = calculateTechBias(minimalMacro({ achievedMilestones: ['fusion', 'agi', 'asi'] }));
        expect(three.techBias).toBeGreaterThan(none.techBias);
    });

    it('increases tech bias with years elapsed', () => {
        const zero = calculateTechBias(minimalMacro({ yearsElapsed: 0 }));
        const ten = calculateTechBias(minimalMacro({ yearsElapsed: 10 }));
        expect(ten.techBias).toBeGreaterThan(zero.techBias);
    });
});

describe('calculateWealthChangeRate', () => {
    it('returns 0 when previous wealth is 0', () => {
        expect(calculateWealthChangeRate(100, 0)).toBe(0);
    });

    it('returns positive rate when wealth increased', () => {
        const rate = calculateWealthChangeRate(110, 100);
        expect(rate).toBeGreaterThan(0);
        expect(rate).toBeCloseTo(0.4, 1); // 10% quarter * 4 = 40% annualized
    });

    it('returns negative rate when wealth decreased', () => {
        const rate = calculateWealthChangeRate(90, 100);
        expect(rate).toBeLessThan(0);
        expect(rate).toBeCloseTo(-0.4, 1);
    });

    it('returns 0 when wealth unchanged', () => {
        expect(calculateWealthChangeRate(100, 100)).toBe(0);
    });
});

describe('calculateEffectiveQuarterlyGrowthFactor', () => {
    it('returns higher factor with AGI milestone than without', () => {
        const macroWithAgi = minimalMacro({
            achievedMilestones: ['agi'],
            aiProductivityGain: 0
        });
        const macroWithoutAgi = minimalMacro({
            achievedMilestones: [],
            aiProductivityGain: 0
        });
        const withAgi = calculateEffectiveQuarterlyGrowthFactor(macroWithAgi);
        const withoutAgi = calculateEffectiveQuarterlyGrowthFactor(macroWithoutAgi);
        expect(withAgi).toBeGreaterThan(withoutAgi);
    });

    it('returns higher factor with ASI than AGI only', () => {
        const agiOnly = calculateEffectiveQuarterlyGrowthFactor(
            minimalMacro({ achievedMilestones: ['agi'], aiProductivityGain: 0 })
        );
        const withAsi = calculateEffectiveQuarterlyGrowthFactor(
            minimalMacro({ achievedMilestones: ['agi', 'asi'], aiProductivityGain: 0 })
        );
        expect(withAsi).toBeGreaterThan(agiOnly);
    });

    it('increases with aiProductivityGain', () => {
        const zero = calculateEffectiveQuarterlyGrowthFactor(
            minimalMacro({ achievedMilestones: [], aiProductivityGain: 0 })
        );
        const high = calculateEffectiveQuarterlyGrowthFactor(
            minimalMacro({ achievedMilestones: [], aiProductivityGain: 0.5 })
        );
        expect(high).toBeGreaterThan(zero);
    });
});

describe('calculateFundamentalSentiment', () => {
    it('returns higher sentiment with higher GDP growth', () => {
        const low = calculateFundamentalSentiment(minimalMacro({ gdpGrowthRate: 0.01 }));
        const high = calculateFundamentalSentiment(minimalMacro({ gdpGrowthRate: 0.08 }));
        expect(high).toBeGreaterThan(low);
    });

    it('returns lower sentiment with higher fear index', () => {
        const low = calculateFundamentalSentiment(minimalMacro({ fearIndex: 10 }));
        const high = calculateFundamentalSentiment(minimalMacro({ fearIndex: 80 }));
        expect(high).toBeLessThan(low);
    });
});

describe('sumFiatConfidenceFromEvents', () => {
    it('returns 0 for empty events', () => {
        expect(sumFiatConfidenceFromEvents([], new Date())).toBe(0);
    });

    it('sums fiat_confidence_change from appliedEffects', () => {
        const events: ActiveEvent[] = [
            {
                id: 'e1',
                name: 'Test',
                description: '',
                startDate: new Date(),
                endDate: null,
                severity: 1,
                appliedEffects: [
                    { type: 'fiat_confidence_change', absolute: -10, description: '' },
                    { type: 'fiat_confidence_change', absolute: -5, description: '' }
                ]
            }
        ];
        expect(sumFiatConfidenceFromEvents(events, new Date())).toBe(-15);
    });

    it('skips expired events', () => {
        const pastDate = new Date('2020-01-01');
        const futureDate = new Date('2030-01-01');
        const events: ActiveEvent[] = [
            {
                id: 'e1',
                name: 'Test',
                description: '',
                startDate: pastDate,
                endDate: new Date('2021-01-01'),
                severity: 1,
                appliedEffects: [{ type: 'fiat_confidence_change', absolute: -20, description: '' }]
            }
        ];
        expect(sumFiatConfidenceFromEvents(events, futureDate)).toBe(0);
    });

    it('handles appliedEffects undefined', () => {
        const events: ActiveEvent[] = [
            {
                id: 'e1',
                name: 'Test',
                description: '',
                startDate: new Date(),
                endDate: null,
                severity: 1,
                appliedEffects: undefined as unknown as []
            }
        ];
        expect(sumFiatConfidenceFromEvents(events, new Date())).toBe(0);
    });
});

describe('sumGdpChangeFromActiveEvents', () => {
    it('returns 0 for empty events', () => {
        expect(sumGdpChangeFromActiveEvents([], new Date())).toBe(0);
    });

    it('sums gdp_change from appliedEffects', () => {
        const events: ActiveEvent[] = [
            {
                id: 'e1',
                name: 'Test',
                description: '',
                startDate: new Date(),
                endDate: null,
                severity: 1,
                appliedEffects: [
                    { type: 'gdp_change', absolute: -0.2, description: '' },
                    { type: 'gdp_change', absolute: -0.1, description: '' }
                ]
            }
        ];
        expect(sumGdpChangeFromActiveEvents(events, new Date())).toBeCloseTo(-0.3, 10);
    });

    it('skips expired events', () => {
        const pastDate = new Date('2020-01-01');
        const futureDate = new Date('2030-01-01');
        const events: ActiveEvent[] = [
            {
                id: 'e1',
                name: 'Test',
                description: '',
                startDate: pastDate,
                endDate: new Date('2021-01-01'),
                severity: 1,
                appliedEffects: [{ type: 'gdp_change', absolute: -0.4, description: '' }]
            }
        ];
        expect(sumGdpChangeFromActiveEvents(events, futureDate)).toBe(0);
    });

    it('scales gdp_change by linear ease-in ramp for rampLinearEaseIn events', () => {
        const start = new Date('2030-01-01');
        const end = new Date('2032-01-01');
        const mid = new Date('2031-01-01');
        const baseEffects = [{ type: 'gdp_change' as const, absolute: -0.1, description: '' }];
        const event: ActiveEvent = {
            id: 'climate_catastrophe',
            name: 'Climate',
            description: '',
            startDate: start,
            endDate: end,
            severity: 4,
            appliedEffects: baseEffects,
            rampLinearEaseIn: true
        };
        expect(sumGdpChangeFromActiveEvents([event], start)).toBeCloseTo(0, 5);
        expect(sumGdpChangeFromActiveEvents([event], mid)).toBeCloseTo(-0.05, 2);
    });
});

describe('sumFiatConfidenceFromEvents ramp', () => {
    it('scales fiat_confidence_change by linear ease-in when rampLinearEaseIn is set', () => {
        const start = new Date('2030-01-01');
        const end = new Date('2032-01-01');
        const mid = new Date('2031-01-01');
        const event: ActiveEvent = {
            id: 'societal_collapse',
            name: 'S',
            description: '',
            startDate: start,
            endDate: end,
            severity: 5,
            appliedEffects: [{ type: 'fiat_confidence_change', absolute: -50, description: '' }],
            rampLinearEaseIn: true
        };
        expect(sumFiatConfidenceFromEvents([event], start)).toBeCloseTo(0, 5);
        expect(sumFiatConfidenceFromEvents([event], mid)).toBeCloseTo(-25, 2);
    });
});
