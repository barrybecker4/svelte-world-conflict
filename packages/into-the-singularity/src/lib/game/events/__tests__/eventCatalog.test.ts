import { describe, it, expect } from 'vitest';
import {
    getAvailableEvents,
    getPolicyProbabilityMultiplier,
    prerequisiteMet,
    type PrerequisiteMacro
} from '#lib/game/events/eventCatalog.js';
import { findBlackSwanEvent } from '#lib/game/events/processor/core.js';
import type { MonetaryStandard } from '#lib/game/types/core.js';
import type { BlackSwanEvent } from '#lib/game/types.js';

const macro = (
    overrides: {
        achievedMilestones?: string[];
        unemploymentRate?: number;
        inflationRate?: number;
        debtToGdp?: number;
        occurredEventIds?: string[];
        monetaryStandard?: MonetaryStandard;
        policyDecisions?: Map<string, { outcome: 'yes' | 'no' }>;
    } = {}
) => ({
    achievedMilestones: [] as string[],
    unemploymentRate: 0,
    inflationRate: 0,
    debtToGdp: 0,
    occurredEventIds: [] as string[],
    ...overrides
});

describe('prerequisiteMet', () => {
    it('unemployment_16 is false when rate below 16%', () => {
        expect(prerequisiteMet('unemployment_16', macro({ unemploymentRate: 0.15 }))).toBe(false);
        expect(prerequisiteMet('unemployment_16', macro({ unemploymentRate: 0 }))).toBe(false);
    });

    it('unemployment_16 is true when rate >= 16%', () => {
        expect(prerequisiteMet('unemployment_16', macro({ unemploymentRate: 0.16 }))).toBe(true);
        expect(prerequisiteMet('unemployment_16', macro({ unemploymentRate: 0.2 }))).toBe(true);
    });

    it('tech milestone prereq is true when in achievedMilestones', () => {
        expect(prerequisiteMet('agi', macro({ achievedMilestones: ['agi'] }))).toBe(true);
        expect(prerequisiteMet('quantum_supremacy', macro({ achievedMilestones: ['quantum_supremacy'] }))).toBe(true);
    });

    it('tech milestone prereq is false when not in achievedMilestones', () => {
        expect(prerequisiteMet('agi', macro({ achievedMilestones: [] }))).toBe(false);
        expect(prerequisiteMet('agi', macro({ achievedMilestones: ['warp_speed'] }))).toBe(false);
    });

    it('inflation_15 is true when inflation > 15%', () => {
        expect(prerequisiteMet('inflation_15', macro({ inflationRate: 0.16 }))).toBe(true);
        expect(prerequisiteMet('inflation_15', macro({ inflationRate: 0.2 }))).toBe(true);
    });

    it('inflation_15 is false when inflation <= 15%', () => {
        expect(prerequisiteMet('inflation_15', macro({ inflationRate: 0.15 }))).toBe(false);
        expect(prerequisiteMet('inflation_15', macro({ inflationRate: 0.1 }))).toBe(false);
    });

    it('inflation_20 is true when inflation >= 20%', () => {
        expect(prerequisiteMet('inflation_20', macro({ inflationRate: 0.2 }))).toBe(true);
        expect(prerequisiteMet('inflation_20', macro({ inflationRate: 0.25 }))).toBe(true);
    });

    it('inflation_20 is false when inflation < 20%', () => {
        expect(prerequisiteMet('inflation_20', macro({ inflationRate: 0.19 }))).toBe(false);
    });

    it('debt_to_gdp_1 is true when debtToGdp > 1', () => {
        expect(prerequisiteMet('debt_to_gdp_1', macro({ debtToGdp: 1.1 }))).toBe(true);
    });

    it('debt_to_gdp_1 is false when debtToGdp <= 1', () => {
        expect(prerequisiteMet('debt_to_gdp_1', macro({ debtToGdp: 1 }))).toBe(false);
        expect(prerequisiteMet('debt_to_gdp_1', macro({ debtToGdp: 0.9 }))).toBe(false);
    });
});

describe('getAvailableEvents', () => {
    it('excludes civil_unrest when unemployment < 16%', () => {
        const result = getAvailableEvents(macro({ unemploymentRate: 0.15 }));
        const civilUnrest = result.find(e => e.id === 'civil_unrest');
        expect(civilUnrest).toBeUndefined();
    });

    it('includes civil_unrest when unemployment >= 16%', () => {
        const result = getAvailableEvents(macro({ unemploymentRate: 0.16 }));
        const civilUnrest = result.find(e => e.id === 'civil_unrest');
        expect(civilUnrest).toBeDefined();
    });

    it('excludes agi-gated events when agi not achieved', () => {
        const result = getAvailableEvents(macro({ achievedMilestones: [] }));
        expect(result.find(e => e.id === 'ai_revolt')).toBeUndefined();
        expect(result.find(e => e.id === 'grey_goo')).toBeUndefined();
        expect(result.find(e => e.id === 'ai_takeover')).toBeUndefined();
    });

    it('includes agi-gated events when agi achieved', () => {
        const result = getAvailableEvents(macro({ achievedMilestones: ['agi'] }));
        expect(result.find(e => e.id === 'ai_revolt')).toBeDefined();
    });

    it('includes grey_goo and ai_takeover when agi and humanoid_1_per_10 achieved', () => {
        const result = getAvailableEvents(macro({ achievedMilestones: ['agi', 'humanoid_1_per_10'] }));
        expect(result.find(e => e.id === 'ai_revolt')).toBeDefined();
        expect(result.find(e => e.id === 'grey_goo')).toBeDefined();
        expect(result.find(e => e.id === 'ai_takeover')).toBeDefined();
    });

    it('excludes bioweapon_accident until gene_editing_diseases is achieved', () => {
        expect(getAvailableEvents(macro()).find(e => e.id === 'bioweapon_accident')).toBeUndefined();
        expect(
            getAvailableEvents(macro({ achievedMilestones: ['gene_editing_diseases'] })).find(
                e => e.id === 'bioweapon_accident'
            )
        ).toBeDefined();
    });

    it('excludes kessler_syndrome until orbital_datacenters (Data Centers in Orbit) is achieved', () => {
        expect(getAvailableEvents(macro()).find(e => e.id === 'kessler_syndrome')).toBeUndefined();
        expect(
            getAvailableEvents(macro({ achievedMilestones: ['orbital_datacenters'] })).find(
                e => e.id === 'kessler_syndrome'
            )
        ).toBeDefined();
    });

    it('excludes quantum_cryptography_break when quantum_supremacy not achieved', () => {
        const result = getAvailableEvents(macro({ achievedMilestones: [] }));
        expect(result.find(e => e.id === 'quantum_cryptography_break')).toBeUndefined();
    });

    it('includes flash_crash_stocks and major_war when they have not yet occurred', () => {
        const result = getAvailableEvents(macro());
        expect(result.find(e => e.id === 'flash_crash_stocks')).toBeDefined();
        expect(result.find(e => e.id === 'major_war')).toBeDefined();
    });

    it('excludes non-repeatable events already in occurredEventIds', () => {
        const result = getAvailableEvents(macro({ occurredEventIds: ['depression'] }));
        expect(result.find(e => e.id === 'depression')).toBeUndefined();
    });

    it('still includes repeatable events when that id is in occurredEventIds', () => {
        const result = getAvailableEvents(macro({ occurredEventIds: ['exchange_hack'] }));
        expect(result.find(e => e.id === 'exchange_hack')).toBeDefined();
    });

    it('excludes nation_btc_reserve and nation_btc_legal_tender after they have occurred', () => {
        const result = getAvailableEvents(
            macro({ occurredEventIds: ['nation_btc_reserve', 'nation_btc_legal_tender'] })
        );
        expect(result.find(e => e.id === 'nation_btc_reserve')).toBeUndefined();
        expect(result.find(e => e.id === 'nation_btc_legal_tender')).toBeUndefined();
    });

    it('excludes events with blockedByEvents when blocker is in occurredEventIds', () => {
        const result = getAvailableEvents(macro({ occurredEventIds: ['bitcoin_standard'] }));
        expect(result.find(e => e.id === 'inflation_spike')).toBeUndefined();
        expect(result.find(e => e.id === 'financial_crisis')).toBeUndefined();
        expect(result.find(e => e.id === 'sovereign_debt_crisis')).toBeUndefined();
        expect(result.find(e => e.id === 'global_cbdc_launch')).toBeUndefined();
        expect(result.find(e => e.id === 'nation_btc_reserve')).toBeUndefined();
        expect(result.find(e => e.id === 'nation_btc_legal_tender')).toBeUndefined();
    });

    it('excludes events blocked by bitcoin_standard when monetaryStandard is bitcoin even if id missing from occurredEventIds', () => {
        const result = getAvailableEvents(macro({ occurredEventIds: [], monetaryStandard: 'bitcoin' }));
        expect(result.find(e => e.id === 'global_cbdc_launch')).toBeUndefined();
        expect(result.find(e => e.id === 'nation_btc_reserve')).toBeUndefined();
    });

    it('includes events with blockedByEvents when occurredEventIds is empty', () => {
        const result = getAvailableEvents(macro({ occurredEventIds: [] }));
        expect(result.find(e => e.id === 'inflation_spike')).toBeDefined();
        expect(result.find(e => e.id === 'financial_crisis')).toBeDefined();
        expect(result.find(e => e.id === 'sovereign_debt_crisis')).toBeDefined();
        expect(result.find(e => e.id === 'nation_btc_reserve')).toBeDefined();
        expect(result.find(e => e.id === 'nation_btc_legal_tender')).toBeDefined();
    });

    it('includes events with blockedByEvents when blocker not in occurredEventIds', () => {
        const result = getAvailableEvents(macro({ occurredEventIds: ['exchange_hack'] }));
        expect(result.find(e => e.id === 'inflation_spike')).toBeDefined();
        expect(result.find(e => e.id === 'nation_btc_reserve')).toBeDefined();
    });

    it('excludes events with requiredOccurredEvents when required event not in occurredEventIds', () => {
        const result = getAvailableEvents(macro({ occurredEventIds: [] }));
        expect(result.find(e => e.id === 'bitcoin_standard')).toBeUndefined();
        expect(result.find(e => e.id === 'currency_reset_bitcoin')).toBeUndefined();
    });

    it('includes events with requiredOccurredEvents when required event is in occurredEventIds', () => {
        const result = getAvailableEvents(macro({ occurredEventIds: ['btc_quantum_proof'] }));
        expect(result.find(e => e.id === 'bitcoin_standard')).toBeDefined();
        expect(result.find(e => e.id === 'currency_reset_bitcoin')).toBeDefined();
    });

    it('excludes ai_safety_treaty when ai_global_limits policy decision was NO', () => {
        const policyDecisions = new Map<string, { outcome: 'yes' | 'no' }>([['ai_global_limits', { outcome: 'no' }]]);
        const result = getAvailableEvents(macro({ achievedMilestones: ['agi'], policyDecisions }));
        expect(result.find(e => e.id === 'ai_safety_treaty')).toBeUndefined();
    });

    it('includes ai_safety_treaty when ai_global_limits policy decision was YES or not yet resolved', () => {
        const withYes = new Map<string, { outcome: 'yes' | 'no' }>([['ai_global_limits', { outcome: 'yes' }]]);
        expect(
            getAvailableEvents(macro({ achievedMilestones: ['agi'], policyDecisions: withYes })).find(
                e => e.id === 'ai_safety_treaty'
            )
        ).toBeDefined();
        expect(
            getAvailableEvents(macro({ achievedMilestones: ['agi'] })).find(e => e.id === 'ai_safety_treaty')
        ).toBeDefined();
    });

    it('excludes climate_catastrophe when terraforming policy is yes', () => {
        const policyDecisions = new Map<string, { outcome: 'yes' | 'no' }>([['terraforming', { outcome: 'yes' }]]);
        const result = getAvailableEvents(macro({ policyDecisions }));
        expect(result.find(e => e.id === 'climate_catastrophe')).toBeUndefined();
    });

    it('includes climate_catastrophe when terraforming is no or unset', () => {
        const noTerraform = new Map<string, { outcome: 'yes' | 'no' }>([['terraforming', { outcome: 'no' }]]);
        expect(
            getAvailableEvents(macro({ policyDecisions: noTerraform })).find(e => e.id === 'climate_catastrophe')
        ).toBeDefined();
        expect(getAvailableEvents(macro()).find(e => e.id === 'climate_catastrophe')).toBeDefined();
    });

    it('excludes resource_depletion when fusion_40_percent is achieved', () => {
        const result = getAvailableEvents(macro({ achievedMilestones: ['fusion_40_percent'] }));
        expect(result.find(e => e.id === 'resource_depletion')).toBeUndefined();
    });

    it('includes resource_depletion when fusion_40_percent is not achieved', () => {
        const result = getAvailableEvents(macro());
        expect(result.find(e => e.id === 'resource_depletion')).toBeDefined();
    });
});

describe('getPolicyProbabilityMultiplier', () => {
    function pm(decisions: Map<string, { outcome: 'yes' | 'no' }>): PrerequisiteMacro {
        return {
            achievedMilestones: [],
            unemploymentRate: 0,
            policyDecisions: decisions
        };
    }

    it('returns 1 when event has no probabilityModifiersFromPolicy', () => {
        const event: BlackSwanEvent = {
            id: 'test',
            name: 'Test',
            description: '',
            baseProbability: 0.01,
            severity: 3,
            duration: { type: 'instant' },
            primaryEffects: [],
            secondaryEffects: [],
            cascadeTriggers: []
        };
        const decisions = new Map([['ai_global_limits', { outcome: 'yes' as const }]]);
        expect(getPolicyProbabilityMultiplier(event, pm(decisions))).toBe(1);
    });

    it('returns 1 when policyDecisions is empty or undefined', () => {
        const event: BlackSwanEvent = {
            id: 'test',
            name: 'Test',
            description: '',
            baseProbability: 0.01,
            severity: 3,
            duration: { type: 'instant' },
            primaryEffects: [],
            secondaryEffects: [],
            cascadeTriggers: [],
            probabilityModifiersFromPolicy: [{ decisionId: 'broadcast_presence', outcome: 'no', multiplier: 0.25 }]
        };
        expect(getPolicyProbabilityMultiplier(event, undefined)).toBe(1);
        expect(getPolicyProbabilityMultiplier(event, pm(new Map()))).toBe(1);
    });

    it('returns matching multiplier when one policy matches', () => {
        const event: BlackSwanEvent = {
            id: 'test',
            name: 'Test',
            description: '',
            baseProbability: 0.01,
            severity: 3,
            duration: { type: 'instant' },
            primaryEffects: [],
            secondaryEffects: [],
            cascadeTriggers: [],
            probabilityModifiersFromPolicy: [
                { decisionId: 'broadcast_presence', outcome: 'no', multiplier: 0.25 },
                { decisionId: 'broadcast_presence', outcome: 'yes', multiplier: 2 }
            ]
        };
        const decisionsNo = new Map([['broadcast_presence', { outcome: 'no' as const }]]);
        const decisionsYes = new Map([['broadcast_presence', { outcome: 'yes' as const }]]);
        expect(getPolicyProbabilityMultiplier(event, pm(decisionsNo))).toBe(0.25);
        expect(getPolicyProbabilityMultiplier(event, pm(decisionsYes))).toBe(2);
    });

    it('returns product when multiple modifiers match different policies', () => {
        const event: BlackSwanEvent = {
            id: 'test',
            name: 'Test',
            description: '',
            baseProbability: 0.01,
            severity: 3,
            duration: { type: 'instant' },
            primaryEffects: [],
            secondaryEffects: [],
            cascadeTriggers: [],
            probabilityModifiersFromPolicy: [
                { decisionId: 'broadcast_presence', outcome: 'yes', multiplier: 2 },
                { decisionId: 'ai_global_limits', outcome: 'yes', multiplier: 0.5 }
            ]
        };
        const decisions = new Map([
            ['broadcast_presence', { outcome: 'yes' as const }],
            ['ai_global_limits', { outcome: 'yes' as const }]
        ]);
        expect(getPolicyProbabilityMultiplier(event, pm(decisions))).toBe(1);
    });

    it('global_cbdc_launch scales up when strict_crypto_regulation is yes', () => {
        const event = findBlackSwanEvent('global_cbdc_launch');
        expect(event?.probabilityModifiersFromPolicy?.length).toBeGreaterThan(0);
        const decisions = new Map([['strict_crypto_regulation', { outcome: 'yes' as const }]]);
        expect(getPolicyProbabilityMultiplier(event!, pm(decisions))).toBeCloseTo(1.85, 5);
    });

    it('global_cbdc_launch multiplies strict and debank_crypto when both yes', () => {
        const event = findBlackSwanEvent('global_cbdc_launch');
        const decisions = new Map<string, { outcome: 'yes' | 'no' }>([
            ['strict_crypto_regulation', { outcome: 'yes' }],
            ['debank_crypto', { outcome: 'yes' }]
        ]);
        expect(getPolicyProbabilityMultiplier(event!, pm(decisions))).toBeCloseTo(1.85 * 1.38, 5);
    });

    it('nation_btc_reserve scales down when strict_crypto_regulation is yes', () => {
        const event = findBlackSwanEvent('nation_btc_reserve');
        expect(event?.probabilityModifiersFromPolicy?.length).toBeGreaterThan(0);
        const decisions = new Map([['strict_crypto_regulation', { outcome: 'yes' as const }]]);
        expect(getPolicyProbabilityMultiplier(event!, pm(decisions))).toBeCloseTo(0.45, 5);
    });

    it('nation_btc_reserve multiplies strict and debank_crypto when both yes', () => {
        const event = findBlackSwanEvent('nation_btc_reserve');
        const decisions = new Map<string, { outcome: 'yes' | 'no' }>([
            ['strict_crypto_regulation', { outcome: 'yes' }],
            ['debank_crypto', { outcome: 'yes' }]
        ]);
        expect(getPolicyProbabilityMultiplier(event!, pm(decisions))).toBeCloseTo(0.45 * 0.52, 5);
    });

    it('stablecoin_depeg scales down when strict_crypto_regulation is yes', () => {
        const event = findBlackSwanEvent('stablecoin_depeg');
        expect(event?.probabilityModifiersFromPolicy?.length).toBeGreaterThan(0);
        const decisions = new Map([['strict_crypto_regulation', { outcome: 'yes' as const }]]);
        expect(getPolicyProbabilityMultiplier(event!, pm(decisions))).toBeCloseTo(0.7, 5);
    });

    it('stablecoin_depeg multiplies strict and debank_crypto when both yes', () => {
        const event = findBlackSwanEvent('stablecoin_depeg');
        const decisions = new Map<string, { outcome: 'yes' | 'no' }>([
            ['strict_crypto_regulation', { outcome: 'yes' }],
            ['debank_crypto', { outcome: 'yes' }]
        ]);
        expect(getPolicyProbabilityMultiplier(event!, pm(decisions))).toBeCloseTo(0.7 * 0.71, 5);
    });

    it('nation_btc_legal_tender scales down slightly when strict_crypto_regulation is yes', () => {
        const event = findBlackSwanEvent('nation_btc_legal_tender');
        expect(event?.probabilityModifiersFromPolicy?.length).toBeGreaterThan(0);
        const decisions = new Map([['strict_crypto_regulation', { outcome: 'yes' as const }]]);
        expect(getPolicyProbabilityMultiplier(event!, pm(decisions))).toBeCloseTo(0.8, 5);
    });

    it('nation_btc_legal_tender multiplies strict and debank_crypto when both yes', () => {
        const event = findBlackSwanEvent('nation_btc_legal_tender');
        const decisions = new Map<string, { outcome: 'yes' | 'no' }>([
            ['strict_crypto_regulation', { outcome: 'yes' }],
            ['debank_crypto', { outcome: 'yes' }]
        ]);
        expect(getPolicyProbabilityMultiplier(event!, pm(decisions))).toBeCloseTo(0.8 * 0.61, 5);
    });

    it('uses policyOutcomeLedger when policyDecisions no longer has the id (pruned)', () => {
        const event = findBlackSwanEvent('global_cbdc_launch');
        const ledger = new Map<string, 'yes' | 'no'>([
            ['strict_crypto_regulation', 'yes'],
            ['debank_crypto', 'yes']
        ]);
        expect(
            getPolicyProbabilityMultiplier(event!, {
                achievedMilestones: [],
                unemploymentRate: 0,
                policyDecisions: new Map(),
                policyOutcomeLedger: ledger
            })
        ).toBeCloseTo(1.85 * 1.38, 5);
    });

    it('china_leads_asi_race multiplies when ai_global_limits and ai_alignment are yes', () => {
        const event = findBlackSwanEvent('china_leads_asi_race');
        expect(event).toBeDefined();
        const decisions = new Map<string, { outcome: 'yes' | 'no' }>([
            ['ai_global_limits', { outcome: 'yes' }],
            ['ai_alignment', { outcome: 'yes' }]
        ]);
        expect(getPolicyProbabilityMultiplier(event!, pm(decisions))).toBeCloseTo(2.35 * 1.95, 5);
    });
});

describe('dystopia cascade events (availability)', () => {
    it('excludes CBDC dystopia follow-ons until global_cbdc_launch has occurred', () => {
        expect(
            getAvailableEvents(macro({ achievedMilestones: ['asi'] })).find(e => e.id === 'cbdc_social_credit_mesh')
        ).toBeUndefined();
    });

    it('includes CBDC dystopia follow-ons after global_cbdc_launch on fiat', () => {
        const m = macro({
            occurredEventIds: ['global_cbdc_launch'],
            achievedMilestones: ['asi'],
            monetaryStandard: 'fiat'
        });
        expect(getAvailableEvents(m).find(e => e.id === 'cbdc_social_credit_mesh')).toBeDefined();
        expect(getAvailableEvents(m).find(e => e.id === 'cbdc_merchant_category_locks')).toBeDefined();
    });

    it('excludes CBDC dystopia follow-ons when bitcoin_standard is in occurredEventIds', () => {
        const m = macro({ occurredEventIds: ['global_cbdc_launch', 'bitcoin_standard'] });
        expect(getAvailableEvents(m).find(e => e.id === 'cbdc_expiring_wallets')).toBeUndefined();
    });

    it('excludes CBDC dystopia follow-ons when monetary standard is already bitcoin', () => {
        const m = macro({ occurredEventIds: ['global_cbdc_launch'], monetaryStandard: 'bitcoin' });
        expect(getAvailableEvents(m).find(e => e.id === 'cbdc_social_credit_mesh')).toBeUndefined();
    });

    it('includes china_leads_asi_race when asi is achieved and not yet occurred', () => {
        expect(
            getAvailableEvents(macro({ achievedMilestones: ['asi'] })).find(e => e.id === 'china_leads_asi_race')
        ).toBeDefined();
    });

    it('excludes china_leads_asi_race without asi prerequisite', () => {
        expect(
            getAvailableEvents(macro({ achievedMilestones: ['agi'] })).find(e => e.id === 'china_leads_asi_race')
        ).toBeUndefined();
    });

    it('excludes genocide_unwanted_demographics until political_opposition_purge has occurred', () => {
        expect(
            getAvailableEvents(macro({ occurredEventIds: ['authoritarian_rise'] })).find(
                e => e.id === 'genocide_unwanted_demographics'
            )
        ).toBeUndefined();
    });

    it('excludes lost_generation_dark_age once it has occurred', () => {
        expect(
            getAvailableEvents(macro({ occurredEventIds: ['lost_generation_dark_age'] })).find(
                e => e.id === 'lost_generation_dark_age'
            )
        ).toBeUndefined();
    });
});
