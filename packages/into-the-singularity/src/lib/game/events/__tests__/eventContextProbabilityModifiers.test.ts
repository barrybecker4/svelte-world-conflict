import { describe, it, expect } from 'vitest';
import { getContextProbabilityMultiplier } from '../eventContextProbabilityModifiers';
import { BLACK_SWAN_EVENTS } from '../eventCatalog';
import type { GameState } from '../../types';

function stateWithPolicyOutcomes(policyOutcomes: Record<string, 'yes' | 'no'>): GameState {
    return {
        macro: {
            politicalStability: 0.8,
            achievedMilestones: [],
            occurredEventIds: [],
            regulatoryEnvironment: {
                ai_ml: 0.5,
                robotics: 0.5,
                biotech: 0.5,
                energy: 0.5,
                finance: 0.5,
                semiconductors: 0.5,
                consumer_tech: 0.5,
                defense: 0.5
            },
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
        const one = getContextProbabilityMultiplier(aiTakeover, stateWithPolicyOutcomes({ ai_political_office: 'no' }));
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

    it('raises takeover odds when thought-reading is not regulated and when kill_sentient_ai is yes', () => {
        const base = getContextProbabilityMultiplier(aiTakeover, stateWithPolicyOutcomes({}));
        const unregulatedMind = getContextProbabilityMultiplier(
            aiTakeover,
            stateWithPolicyOutcomes({ tech_read_thoughts: 'no' })
        );
        const killYes = getContextProbabilityMultiplier(
            aiTakeover,
            stateWithPolicyOutcomes({ kill_sentient_ai: 'yes' })
        );
        expect(unregulatedMind).toBeGreaterThan(base);
        expect(killYes).toBeGreaterThan(base);
    });
});

describe('getContextProbabilityMultiplier — china_leads_asi_race', () => {
    const china = BLACK_SWAN_EVENTS.find(e => e.id === 'china_leads_asi_race');
    if (!china) throw new Error('china_leads_asi_race event missing');

    it('is higher when bitcoin adoption is low and political stability is stressed (agi milestone)', () => {
        const lowBtc = {
            macro: {
                politicalStability: 0.45,
                achievedMilestones: ['agi', 'asi'],
                occurredEventIds: [],
                regulatoryEnvironment: {
                    ai_ml: 0.5,
                    robotics: 0.5,
                    biotech: 0.5,
                    energy: 0.5,
                    finance: 0.5,
                    semiconductors: 0.5,
                    consumer_tech: 0.5,
                    defense: 0.5
                },
                fiatConfidence: 0.95,
                bitcoinAdoption: 5,
                policyDecisions: new Map()
            }
        } as unknown as GameState;
        const highBtc = {
            macro: {
                ...lowBtc.macro,
                bitcoinAdoption: 40,
                politicalStability: 0.85
            }
        } as unknown as GameState;

        expect(getContextProbabilityMultiplier(china, lowBtc)).toBeGreaterThan(
            getContextProbabilityMultiplier(china, highBtc)
        );
    });
});

describe('getContextProbabilityMultiplier — climate and energy policy', () => {
    const climate = BLACK_SWAN_EVENTS.find(e => e.id === 'climate_catastrophe');
    const blackout = BLACK_SWAN_EVENTS.find(e => e.id === 'energy_blackout');
    if (!climate || !blackout) throw new Error('climate or energy_blackout missing');

    it('reduces climate_catastrophe odds when fusion_commons and energy_limits are yes', () => {
        const base = getContextProbabilityMultiplier(climate, stateWithPolicyOutcomes({}));
        const mitigated = getContextProbabilityMultiplier(
            climate,
            stateWithPolicyOutcomes({ fusion_commons: 'yes', energy_limits: 'yes' })
        );
        expect(mitigated).toBeLessThan(base);
    });

    it('reduces energy_blackout odds further when fusion_commons and energy_limits are yes', () => {
        const base = getContextProbabilityMultiplier(blackout, stateWithPolicyOutcomes({}));
        const mitigated = getContextProbabilityMultiplier(
            blackout,
            stateWithPolicyOutcomes({ fusion_commons: 'yes', energy_limits: 'yes' })
        );
        expect(mitigated).toBeLessThan(base);
    });
});

describe('getContextProbabilityMultiplier — AI frontier velocity', () => {
    const greyGoo = BLACK_SWAN_EVENTS.find(e => e.id === 'grey_goo');
    if (!greyGoo) throw new Error('grey_goo missing');

    it('increases grey_goo context multiplier when AI tech multiplier and productivity are high', () => {
        const calm = {
            macro: {
                politicalStability: 0.8,
                achievedMilestones: ['agi', 'humanoid_1_per_10'],
                occurredEventIds: [],
                regulatoryEnvironment: {
                    ai_ml: 0.5,
                    robotics: 0.5,
                    biotech: 0.5,
                    energy: 0.5,
                    finance: 0.5,
                    semiconductors: 0.5,
                    consumer_tech: 0.5,
                    defense: 0.5
                },
                fiatConfidence: 0.95,
                bitcoinAdoption: 5,
                techProgressMultiplier: { ai: 1.05 },
                aiProductivityGain: 0.2,
                policyDecisions: new Map()
            }
        } as unknown as GameState;
        const hot = {
            macro: {
                ...calm.macro,
                techProgressMultiplier: { ai: 1.45 },
                aiProductivityGain: 0.9
            }
        } as unknown as GameState;

        expect(getContextProbabilityMultiplier(greyGoo, hot)).toBeGreaterThan(
            getContextProbabilityMultiplier(greyGoo, calm)
        );
    });
});

describe('getContextProbabilityMultiplier — dystopia policy combos', () => {
    const authoritarian = BLACK_SWAN_EVENTS.find(e => e.id === 'authoritarian_rise');
    const cbdc = BLACK_SWAN_EVENTS.find(e => e.id === 'global_cbdc_launch');
    if (!authoritarian || !cbdc) throw new Error('events missing');

    it('raises authoritarian_rise when debank_crypto is yes', () => {
        const base = getContextProbabilityMultiplier(authoritarian, stateWithPolicyOutcomes({}));
        const debank = getContextProbabilityMultiplier(
            authoritarian,
            stateWithPolicyOutcomes({ debank_crypto: 'yes' })
        );
        expect(debank).toBeGreaterThan(base);
    });

    it('raises authoritarian_rise and global_cbdc_launch when chimeras yes and thought-reading regulation is rejected', () => {
        const combo = stateWithPolicyOutcomes({ chimeras: 'yes', tech_read_thoughts: 'no' });
        const baseA = getContextProbabilityMultiplier(authoritarian, stateWithPolicyOutcomes({}));
        const baseC = getContextProbabilityMultiplier(cbdc, stateWithPolicyOutcomes({}));
        expect(getContextProbabilityMultiplier(authoritarian, combo)).toBeGreaterThan(baseA);
        expect(getContextProbabilityMultiplier(cbdc, combo)).toBeGreaterThan(baseC);
    });

    it('raises alien_contact probability context when mars_landing milestone is achieved', () => {
        const alien = BLACK_SWAN_EVENTS.find(e => e.id === 'alien_contact');
        if (!alien) throw new Error('alien_contact missing');
        const before = {
            macro: {
                politicalStability: 0.8,
                achievedMilestones: ['orbital_datacenters'],
                occurredEventIds: [],
                regulatoryEnvironment: {
                    ai_ml: 0.5,
                    robotics: 0.5,
                    biotech: 0.5,
                    energy: 0.5,
                    finance: 0.5,
                    semiconductors: 0.5,
                    consumer_tech: 0.5,
                    defense: 0.5
                },
                fiatConfidence: 0.95,
                bitcoinAdoption: 5,
                policyDecisions: new Map()
            }
        } as unknown as GameState;
        const after = {
            macro: {
                ...before.macro,
                achievedMilestones: ['orbital_datacenters', 'mars_landing']
            }
        } as unknown as GameState;
        expect(getContextProbabilityMultiplier(alien, after)).toBeGreaterThan(
            getContextProbabilityMultiplier(alien, before)
        );
    });
});

describe('getContextProbabilityMultiplier — bitcoin standard', () => {
    const civil = BLACK_SWAN_EVENTS.find(e => e.id === 'civil_unrest');
    const major = BLACK_SWAN_EVENTS.find(e => e.id === 'major_war');
    if (!civil || !major) throw new Error('events missing');

    function stressedMacro(overrides: Record<string, unknown>) {
        return {
            macro: {
                politicalStability: 0.4,
                achievedMilestones: [] as string[],
                occurredEventIds: [] as string[],
                regulatoryEnvironment: {
                    ai_ml: 0.5,
                    robotics: 0.5,
                    biotech: 0.5,
                    energy: 0.5,
                    finance: 0.5,
                    semiconductors: 0.5,
                    consumer_tech: 0.5,
                    defense: 0.5
                },
                fiatConfidence: 0.95,
                bitcoinAdoption: 5,
                policyDecisions: new Map(),
                ...overrides
            }
        } as unknown as GameState;
    }

    it('halves civil_unrest context multiplier when bitcoin_standard occurred', () => {
        const without = stressedMacro({});
        const withBtc = stressedMacro({ occurredEventIds: ['bitcoin_standard'] });
        const baseM = getContextProbabilityMultiplier(civil, without);
        expect(getContextProbabilityMultiplier(civil, withBtc)).toBeCloseTo(baseM * 0.5, 5);
    });

    it('reduces major_war context multiplier under bitcoin monetary standard', () => {
        const without = stressedMacro({ politicalStability: 0.8 });
        const withBtc = stressedMacro({ politicalStability: 0.8, monetaryStandard: 'bitcoin' });
        expect(getContextProbabilityMultiplier(major, withBtc)).toBeCloseTo(
            getContextProbabilityMultiplier(major, without) * 0.48,
            5
        );
    });
});

describe('getContextProbabilityMultiplier — nuclear_meltdown fusion', () => {
    const meltdown = BLACK_SWAN_EVENTS.find(e => e.id === 'nuclear_meltdown');
    if (!meltdown) throw new Error('nuclear_meltdown missing');

    it('applies 0.9 multiplier at fusion_10_percent milestone', () => {
        const none = {
            macro: {
                politicalStability: 0.8,
                achievedMilestones: [] as string[],
                occurredEventIds: [] as string[],
                regulatoryEnvironment: {},
                fiatConfidence: 0.95,
                bitcoinAdoption: 5,
                policyDecisions: new Map()
            }
        } as unknown as GameState;
        const fusion = {
            macro: {
                ...none.macro,
                achievedMilestones: ['fusion_10_percent']
            }
        } as unknown as GameState;
        expect(getContextProbabilityMultiplier(meltdown, fusion)).toBeCloseTo(
            getContextProbabilityMultiplier(meltdown, none) * 0.9,
            5
        );
    });
});
