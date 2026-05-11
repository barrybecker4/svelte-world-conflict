import { describe, it, expect } from 'vitest';
import {
    buildEmergencyLiquidationOrders,
    buildPartialDeRiskOrders,
    buildTreasuryBitcoinSolvencyOrders
} from '../emergencyLiquidation';
import { minimalCompany, minimalMacro, minimalAiDecisionContext } from '../../../__tests__/aiTestHelpers';
import { AI_COMPANY_PRESET_PROFILES } from '../../../shared/companyPresetProfiles';

describe('buildEmergencyLiquidationOrders', () => {
    it('sells non-bitcoin assets first and omits bitcoin when others exist', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 10_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 100,
                bond_index: 50,
                gold: 20,
                bitcoin: 5,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const macro = minimalMacro({
            assetPrices: { stockIndex: 10, bondIndex: 10, gold: 100, bitcoin: 50_000, realEstate: 100 }
        });
        const orders = buildEmergencyLiquidationOrders(minimalAiDecisionContext({ company, macro }));
        expect(orders.every(o => o.side === 'sell')).toBe(true);
        expect(orders.map(o => o.asset)).not.toContain('bitcoin');
        expect(orders.length).toBeGreaterThanOrEqual(1);
    });

    it('sells bitcoin when portfolio is bitcoin-only among liquid assets', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 1_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 10,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const macro = minimalMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 40_000, realEstate: 300_000 }
        });
        const orders = buildEmergencyLiquidationOrders(minimalAiDecisionContext({ company, macro }));
        expect(orders.some(o => o.asset === 'bitcoin' && o.side === 'sell')).toBe(true);
    });
});

describe('buildTreasuryBitcoinSolvencyOrders', () => {
    it('sells a slice of BTC when treasury AI cash is short of annualized costs on Bitcoin standard', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 1000,
            valuation: 5_000_000,
            dailyCosts: {
                payroll: 0,
                aiServices: 0,
                infrastructure: 0,
                debtService: 0,
                rdSpend: 0,
                marketingSpend: 0,
                total: 10_000
            },
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 100,
                real_estate: 0,
                player_companies: new Map()
            },
            aiCompanyPreset: 'strategy'
        });
        const macro = minimalMacro({
            monetaryStandard: 'bitcoin',
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 }
        });
        const ctx = minimalAiDecisionContext({
            company,
            macro,
            profile: AI_COMPANY_PRESET_PROFILES.strategy
        });
        const orders = buildTreasuryBitcoinSolvencyOrders(ctx);
        expect(orders.some(o => o.asset === 'bitcoin' && o.side === 'sell')).toBe(true);
    });

    it('returns no orders when cash covers annualized costs buffer', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 5_000_000,
            valuation: 8_000_000,
            dailyCosts: {
                payroll: 0,
                aiServices: 0,
                infrastructure: 0,
                debtService: 0,
                rdSpend: 0,
                marketingSpend: 0,
                total: 1000
            },
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 50,
                real_estate: 0,
                player_companies: new Map()
            },
            aiCompanyPreset: 'strategy'
        });
        const macro = minimalMacro({ monetaryStandard: 'bitcoin' });
        const ctx = minimalAiDecisionContext({
            company,
            macro,
            profile: AI_COMPANY_PRESET_PROFILES.strategy
        });
        expect(buildTreasuryBitcoinSolvencyOrders(ctx)).toEqual([]);
    });
});

describe('buildPartialDeRiskOrders', () => {
    it('returns no orders when cash ratio outside de-risk band', () => {
        const rich = minimalCompany({ id: 'c1', cash: 200_000, valuation: 1_000_000 });
        const macro = minimalMacro();
        expect(
            buildPartialDeRiskOrders(
                minimalAiDecisionContext({
                    company: rich,
                    macro
                })
            )
        ).toEqual([]);
    });

    it('returns sells for non-bitcoin only inside band with liquid holdings', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 120_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 100,
                bond_index: 0,
                gold: 0,
                bitcoin: 50,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const macro = minimalMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 }
        });
        const orders = buildPartialDeRiskOrders(minimalAiDecisionContext({ company, macro }));
        expect(orders.length).toBeGreaterThan(0);
        expect(orders.every(o => o.asset !== 'bitcoin')).toBe(true);
    });

    it('returns empty when only bitcoin is held aside from cash in band', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 120_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 10,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const macro = minimalMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 }
        });
        expect(buildPartialDeRiskOrders(minimalAiDecisionContext({ company, macro }))).toEqual([]);
    });
});
