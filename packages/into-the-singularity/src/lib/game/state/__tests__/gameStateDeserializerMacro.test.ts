import { describe, it, expect } from 'vitest';
import { deserializeMacroState } from '../gameStateDeserializerMacro';
import { getResolvedPolicyOutcome } from '../../policy/policyOutcomeLedger';
import { TECH_CATEGORIES } from '../../techTree/techTree';

function minimalMacro(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
        initialStockIndex: 5000,
        globalGdp: 100_000_000_000_000,
        assetPrices: { bitcoin: 50_000, stockIndex: 5000, gold: 2000, bondIndex: 100, realEstate: 100 },
        ...overrides
    };
}

describe('deserializeMacroState', () => {
    it('uses defaults for numbers and empty arrays with minimal payload', () => {
        const raw = minimalMacro();
        const result = deserializeMacroState(raw as any);
        expect(result.initialStockIndex).toBe(5000);
        expect(result.globalGdp).toBe(100_000_000_000_000);
        expect(result.activeEvents).toEqual([]);
        expect(result.pendingCascades).toEqual([]);
        expect(result.occurredEventIds).toEqual([]);
        expect(result.policyDecisions).toBeInstanceOf(Map);
        expect(result.pendingPolicyQuestions).toEqual([]);
        expect(result.bootVotes).toBeInstanceOf(Set);
        expect(result.resolvedPolicyQuestionIds).toBeInstanceOf(Set);
        expect(result.resolvedPolicyQuestionIds?.size).toBe(0);
    });

    it('merges policy decision keys into resolvedPolicyQuestionIds for older saves', () => {
        const raw = minimalMacro({
            policyDecisions: {
                historic_q: {
                    questionId: 'historic_q',
                    outcome: 'yes',
                    effectiveProbability: 0.5,
                    resolvedAt: '2030-01-01T00:00:00.000Z',
                    votes: {}
                }
            }
        });
        const result = deserializeMacroState(raw as any);
        expect(result.resolvedPolicyQuestionIds?.has('historic_q')).toBe(true);
    });

    it('migrates btc_self_custody_tax_regime to wealth_taxes', () => {
        const raw = minimalMacro({
            policyDecisions: {
                btc_self_custody_tax_regime: {
                    questionId: 'btc_self_custody_tax_regime',
                    outcome: 'yes',
                    effectiveProbability: 0.5,
                    resolvedAt: '2030-01-01T00:00:00.000Z',
                    votes: {}
                }
            },
            policyOutcomeLedger: { btc_self_custody_tax_regime: 'yes' },
            resolvedPolicyQuestionIds: ['btc_self_custody_tax_regime']
        });
        const result = deserializeMacroState(raw as any);
        expect(result.policyDecisions.has('btc_self_custody_tax_regime')).toBe(false);
        expect(result.policyDecisions.get('wealth_taxes')?.outcome).toBe('yes');
        expect(result.policyDecisions.get('wealth_taxes')?.questionId).toBe('wealth_taxes');
        expect(getResolvedPolicyOutcome(result, 'wealth_taxes')).toBe('yes');
        expect(result.resolvedPolicyQuestionIds?.has('wealth_taxes')).toBe(true);
        expect(result.resolvedPolicyQuestionIds?.has('btc_self_custody_tax_regime')).toBe(false);
    });

    it('preserves achievedMilestoneDates and strips legacy effectiveUnlockYears', () => {
        const raw = minimalMacro({
            achievedMilestoneDates: { m1: '2035-01-01' },
            effectiveUnlockYears: { ai: 2 }
        });
        const result = deserializeMacroState(raw as any);
        expect(result.achievedMilestoneDates).toEqual({ m1: '2035-01-01' });
        expect((result as any).effectiveUnlockYears).toBeUndefined();
    });

    it('defaults achievedMilestoneDates when absent or invalid', () => {
        expect(deserializeMacroState(minimalMacro() as any).achievedMilestoneDates).toEqual({});
        expect(
            deserializeMacroState(minimalMacro({ achievedMilestoneDates: [] }) as any).achievedMilestoneDates
        ).toEqual({});
    });
});

describe('deserializeMacroState techProgressMultiplier', () => {
    it('uses number as global multiplier for all categories', () => {
        const raw = minimalMacro({ techProgressMultiplier: 1.5 });
        const result = deserializeMacroState(raw as any);
        for (const category of TECH_CATEGORIES) {
            expect(result.techProgressMultiplier[category]).toBe(1.5);
        }
    });

    it('uses object with partial keys and defaults missing to 1.0', () => {
        const raw = minimalMacro({
            techProgressMultiplier: { ai: 2.0, robotics: 0.5 }
        });
        const result = deserializeMacroState(raw as any);
        expect(result.techProgressMultiplier.ai).toBe(2.0);
        expect(result.techProgressMultiplier.robotics).toBe(0.5);
        for (const category of TECH_CATEGORIES) {
            if (category !== 'ai' && category !== 'robotics') {
                expect(result.techProgressMultiplier[category]).toBe(1.0);
            }
        }
    });

    it('defaults to 1.0 for all when invalid or empty', () => {
        const raw = minimalMacro({ techProgressMultiplier: null });
        const result = deserializeMacroState(raw as any);
        for (const category of TECH_CATEGORIES) {
            expect(result.techProgressMultiplier[category]).toBe(1.0);
        }
    });

    it('defaults globalTechProgressPolicyMultiplier to 1 when omitted in saved macro', () => {
        const base = minimalMacro() as Record<string, unknown>;
        delete base.globalTechProgressPolicyMultiplier;
        const result = deserializeMacroState(base as any);
        expect(result.globalTechProgressPolicyMultiplier).toBe(1);
    });
});

describe('deserializeMacroState assetPrices.bitcoin', () => {
    it('throws when assetPrices.bitcoin is missing', () => {
        const raw = minimalMacro({ assetPrices: { stockIndex: 5000 } });
        expect(() => deserializeMacroState(raw as any)).toThrow(/assetPrices\.bitcoin must be a positive number/);
    });

    it('throws when assetPrices.bitcoin is invalid', () => {
        expect(() => deserializeMacroState(minimalMacro({ assetPrices: { bitcoin: 0 } }) as any)).toThrow(
            /assetPrices\.bitcoin must be a positive number/
        );
        expect(() => deserializeMacroState(minimalMacro({ assetPrices: { bitcoin: -1 } }) as any)).toThrow(
            /assetPrices\.bitcoin must be a positive number/
        );
        expect(() => deserializeMacroState(minimalMacro({ assetPrices: { bitcoin: NaN } }) as any)).toThrow(
            /assetPrices\.bitcoin must be a positive number/
        );
    });

    it('succeeds when assetPrices.bitcoin is a positive finite number', () => {
        const raw = minimalMacro({ assetPrices: { bitcoin: 50_000 } });
        const result = deserializeMacroState(raw as any);
        expect(result.assetPrices.bitcoin).toBe(50_000);
    });
});

describe('deserializeMacroState btcPerDollarAtTransition', () => {
    it('uses explicit btcPerDollarAtTransition when positive', () => {
        const raw = minimalMacro({ btcPerDollarAtTransition: 0.00002 });
        const result = deserializeMacroState(raw as any);
        expect(result.btcPerDollarAtTransition).toBe(0.00002);
    });

    it('derives from assetPrices.bitcoin when monetaryStandard is bitcoin and no explicit value', () => {
        const raw = minimalMacro({
            monetaryStandard: 'bitcoin',
            assetPrices: { bitcoin: 100_000 }
            // no btcPerDollarAtTransition
        });
        const result = deserializeMacroState(raw as any);
        expect(result.btcPerDollarAtTransition).toBe(1 / 100_000);
    });

    it('leaves btcPerDollarAtTransition undefined when not bitcoin standard and no explicit value', () => {
        const raw = minimalMacro({ monetaryStandard: 'fiat' });
        const result = deserializeMacroState(raw as any);
        expect(result.btcPerDollarAtTransition).toBeUndefined();
    });
});

describe('deserializeMacroState techProgressEventFactors', () => {
    it('returns undefined for null, array, or non-object', () => {
        expect(
            deserializeMacroState(minimalMacro({ techProgressEventFactors: null }) as any).techProgressEventFactors
        ).toBeUndefined();
        expect(
            deserializeMacroState(minimalMacro({ techProgressEventFactors: [] }) as any).techProgressEventFactors
        ).toBeUndefined();
        expect(
            deserializeMacroState(minimalMacro({ techProgressEventFactors: 'x' }) as any).techProgressEventFactors
        ).toBeUndefined();
    });

    it('returns undefined when object has no finite numeric entries', () => {
        expect(
            deserializeMacroState(minimalMacro({ techProgressEventFactors: { a: NaN, b: '1' } }) as any)
                .techProgressEventFactors
        ).toBeUndefined();
        expect(
            deserializeMacroState(minimalMacro({ techProgressEventFactors: {} }) as any).techProgressEventFactors
        ).toBeUndefined();
    });

    it('keeps only finite numeric entries', () => {
        const raw = minimalMacro({
            techProgressEventFactors: { ai: 1.5, bad: NaN, skip: 'x', robotics: 0.5 }
        });
        const result = deserializeMacroState(raw as any);
        expect(result.techProgressEventFactors).toEqual({ ai: 1.5, robotics: 0.5 });
    });
});

describe('deserializeMacroState btcFlowPremiumAnnual', () => {
    it('reads optional btcFlowPremiumAnnual', () => {
        const raw = minimalMacro({ btcFlowPremiumAnnual: 0.06 });
        const result = deserializeMacroState(raw as any);
        expect(result.btcFlowPremiumAnnual).toBe(0.06);
    });

    it('defaults when absent', () => {
        const result = deserializeMacroState(minimalMacro() as any);
        expect(result.btcFlowPremiumAnnual).toBeUndefined();
    });
});

describe('deserializeMacroState postBtcDriftRegime', () => {
    it('defaults postBtcDriftRegime when absent for older saves', () => {
        const result = deserializeMacroState(minimalMacro() as any);
        expect(result.postBtcDriftRegime).toEqual({
            enabled: false,
            startAfterYears: 0,
            rampYears: 2,
            transitionYear: 0,
            assetTargetAnnualDrift: {}
        });
    });

    it('keeps finite drift values and normalizes invalid fields', () => {
        const raw = minimalMacro({
            postBtcDriftRegime: {
                enabled: true,
                startAfterYears: 4,
                rampYears: 2,
                transitionYear: 11,
                assetTargetAnnualDrift: {
                    stock_index: 0.01,
                    real_estate: 0.004,
                    gold: -0.002,
                    bitcoin: 'nope',
                    bond_index: NaN
                }
            }
        });
        const result = deserializeMacroState(raw as any);
        expect(result.postBtcDriftRegime).toEqual({
            enabled: true,
            startAfterYears: 4,
            rampYears: 2,
            transitionYear: 11,
            assetTargetAnnualDrift: {
                stock_index: 0.01,
                real_estate: 0.004,
                gold: -0.002
            }
        });
    });
});
