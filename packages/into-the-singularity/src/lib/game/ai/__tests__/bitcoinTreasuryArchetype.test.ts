import { describe, it, expect } from 'vitest';
import {
    isBitcoinTreasuryCompany,
    treasuryFullBitcoinInvestRulesActive,
    usesHardBitcoinInvestmentRules
} from '../shared/context';
import { AI_COMPANY_PRESET_PROFILES } from '../shared/companyPresetProfiles';
import {
    TREASURY_FULL_BTC_INVEST_RULES_MIN_ADOPTION_PCT,
    TREASURY_FULL_BTC_INVEST_RULES_MIN_YEARS,
    TREASURY_MIN_RD_PERCENT
} from '#lib/game/constants/bitcoinTreasuryConstants.js';
import { generateAIBudget } from '../AIDecisionEngine';
import { decideInvestments } from '../budget/investments';
import { buildEmergencyLiquidationOrders } from '../budget/investments/emergencyLiquidation';
import { minimalCompany, minimalMacro, minimalGameState, minimalAiDecisionContext } from './aiTestHelpers';
import { getHardMaximalistMinMarketingPercent } from '../budget/hardMaximalistDiscretionary';

describe('Bitcoin treasury archetype helpers', () => {
    it('Strategy preset is a treasury company', () => {
        const ctx = minimalAiDecisionContext({
            company: minimalCompany({ id: 'c', aiCompanyPreset: 'strategy' }),
            macro: minimalMacro(),
            profile: AI_COMPANY_PRESET_PROFILES.strategy
        });
        expect(isBitcoinTreasuryCompany(ctx)).toBe(true);
        expect(AI_COMPANY_PRESET_PROFILES.strategy.bitcoinTreasuryCompany).toBe(true);
    });

    it('synthetic profile with bitcoinTreasuryCompany is detected', () => {
        const ctx = minimalAiDecisionContext({
            company: minimalCompany({ id: 'c' }),
            macro: minimalMacro(),
            profile: {
                ...AI_COMPANY_PRESET_PROFILES.meta,
                impliedStance: 'maximalist',
                bitcoinTreasuryCompany: true,
                forceHardBitcoinRules: true,
                investmentProfileOverride: 'hard',
                bitcoinFractionMultiplier: 1.1,
                investmentCapMultiplier: 1.1,
                altAssetFractionMultiplier: 0.15
            }
        });
        expect(isBitcoinTreasuryCompany(ctx)).toBe(true);
    });

    it('google preset is not treasury', () => {
        const ctx = minimalAiDecisionContext({
            company: minimalCompany({ id: 'c', aiCompanyPreset: 'google' }),
            macro: minimalMacro(),
            profile: AI_COMPANY_PRESET_PROFILES.google
        });
        expect(isBitcoinTreasuryCompany(ctx)).toBe(false);
    });

    it('defers full hard-BTC invest rules until adoption and years thresholds', () => {
        const earlyMacro = minimalMacro({
            yearsElapsed: 0,
            bitcoinAdoption: 0
        });
        const lateMacro = minimalMacro({
            yearsElapsed: TREASURY_FULL_BTC_INVEST_RULES_MIN_YEARS,
            bitcoinAdoption: TREASURY_FULL_BTC_INVEST_RULES_MIN_ADOPTION_PCT
        });
        const company = minimalCompany({ id: 'c' });
        const early = minimalAiDecisionContext({
            company,
            macro: earlyMacro,
            profile: AI_COMPANY_PRESET_PROFILES.strategy
        });
        const late = minimalAiDecisionContext({
            company,
            macro: lateMacro,
            profile: AI_COMPANY_PRESET_PROFILES.strategy
        });
        expect(treasuryFullBitcoinInvestRulesActive(early)).toBe(false);
        expect(treasuryFullBitcoinInvestRulesActive(late)).toBe(true);
        expect(usesHardBitcoinInvestmentRules(early)).toBe(false);
        expect(usesHardBitcoinInvestmentRules(late)).toBe(true);
    });
});

describe('Treasury operating budget (medium AI difficulty)', () => {
    it('enforces marketing floor and minimum RD for Strategy on medium difficulty', () => {
        const company = minimalCompany({
            id: 'strat',
            industry: 'ai_ml',
            aiCompanyPreset: 'strategy',
            aiStance: 'maximalist',
            cash: 2e6,
            valuation: 5e6
        });
        const state = minimalGameState();
        state.companies.set(company.id, company);
        const budget = generateAIBudget(company, state, 'medium');
        expect(budget.marketingPercent).toBeGreaterThanOrEqual(getHardMaximalistMinMarketingPercent('ai_ml') - 1e-6);
        expect(budget.rdPercent).toBeGreaterThanOrEqual(TREASURY_MIN_RD_PERCENT - 1e-6);
        expect(
            budget.rdPercent + budget.marketingPercent + budget.engineeringPercent + budget.manufacturingPercent
        ).toBeLessThanOrEqual(100 + 1e-6);
    });
});

describe('Treasury emergency liquidation', () => {
    it('does not sell bitcoin when portfolio is BTC-only and company is treasury', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 1_000,
            valuation: 1_000_000,
            aiCompanyPreset: 'strategy',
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
        const orders = buildEmergencyLiquidationOrders(
            minimalAiDecisionContext({
                company,
                macro,
                profile: AI_COMPANY_PRESET_PROFILES.strategy
            })
        );
        expect(orders.some(o => o.asset === 'bitcoin')).toBe(false);
    });
});

describe('Treasury vs non-treasury BTC buys', () => {
    it('Strategy still allocates more to BTC buys than google at same cash when gates satisfied', () => {
        const macro = minimalMacro({
            bitcoinAdoption: 25,
            yearsElapsed: 1,
            marketSentiment: 0.5,
            inflationRate: 0.03,
            monetaryStandard: 'fiat',
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50000, realEstate: 300000 }
        });
        const strategyCompany = minimalCompany({
            id: 'strategy-co',
            aiCompanyPreset: 'strategy',
            aiStance: 'maximalist',
            cash: 500_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });
        const googleCompany = minimalCompany({
            id: 'google-co',
            aiCompanyPreset: 'google',
            aiStance: 'diversified',
            cash: 500_000,
            valuation: 1_000_000,
            portfolio: {
                stock_index: 0,
                bond_index: 0,
                gold: 0,
                bitcoin: 0,
                real_estate: 0,
                player_companies: new Map()
            }
        });

        const strategyOrders = decideInvestments(
            minimalAiDecisionContext({
                company: strategyCompany,
                macro,
                difficulty: 'medium',
                stance: 'maximalist',
                profile: AI_COMPANY_PRESET_PROFILES.strategy
            })
        );
        const googleOrders = decideInvestments(
            minimalAiDecisionContext({
                company: googleCompany,
                macro,
                difficulty: 'medium',
                stance: 'diversified',
                profile: AI_COMPANY_PRESET_PROFILES.google
            })
        );

        const strategyBtc = strategyOrders
            .filter(o => o.asset === 'bitcoin' && o.side === 'buy')
            .reduce((sum, o) => sum + o.amount, 0);
        const googleBtc = googleOrders
            .filter(o => o.asset === 'bitcoin' && o.side === 'buy')
            .reduce((sum, o) => sum + o.amount, 0);
        expect(strategyBtc).toBeGreaterThan(googleBtc);
    });

    it('does not emit bitcoin buy orders under bitcoin standard', () => {
        const macro = minimalMacro({
            bitcoinAdoption: 80,
            yearsElapsed: 10,
            monetaryStandard: 'bitcoin',
            assetPrices: { stockIndex: 1, bondIndex: 1, gold: 1, bitcoin: 50_000, realEstate: 1 }
        });
        const strategyCompany = minimalCompany({
            id: 'strategy-btc',
            aiCompanyPreset: 'strategy',
            aiStance: 'maximalist',
            cash: 500_000,
            valuation: 1_000_000
        });

        const orders = decideInvestments(
            minimalAiDecisionContext({
                company: strategyCompany,
                macro,
                difficulty: 'hard',
                stance: 'maximalist',
                profile: AI_COMPANY_PRESET_PROFILES.strategy
            })
        );

        expect(orders.some(o => o.asset === 'bitcoin' && o.side === 'buy')).toBe(false);
    });

    it('does not emit any non-bitcoin buy orders for Strategy under bitcoin standard (HODL)', () => {
        const macro = minimalMacro({
            bitcoinAdoption: 80,
            yearsElapsed: 10,
            monetaryStandard: 'bitcoin',
            marketSentiment: 0.9,
            inflationRate: 0.2,
            assetPrices: { stockIndex: 1, bondIndex: 1, gold: 1, bitcoin: 50_000, realEstate: 1 }
        });
        const strategyCompany = minimalCompany({
            id: 'strategy-hodl',
            aiCompanyPreset: 'strategy',
            aiStance: 'maximalist',
            cash: 500_000,
            valuation: 1_000_000
        });

        const orders = decideInvestments(
            minimalAiDecisionContext({
                company: strategyCompany,
                macro,
                difficulty: 'hard',
                stance: 'maximalist',
                profile: AI_COMPANY_PRESET_PROFILES.strategy
            })
        );

        expect(
            orders.some(
                o =>
                    o.side === 'buy' &&
                    (o.asset === 'stock_index' ||
                        o.asset === 'gold' ||
                        o.asset === 'real_estate' ||
                        o.asset === 'bond_index')
            )
        ).toBe(false);
    });
});
