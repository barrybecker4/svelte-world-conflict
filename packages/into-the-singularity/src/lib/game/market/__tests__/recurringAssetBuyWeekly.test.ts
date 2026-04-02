import { describe, it, expect } from 'vitest';
import { processRecurringAssetBuyWeekly, normalizeCompanyRecurringFields } from '../recurringAssetBuyWeekly';
import { createInitialGameState } from '$lib/game/state/gameStateFactory';
import type { Company, GameConfiguration, PlayerSetup } from '$lib/game/types';

function minimalConfig(overrides: Partial<GameConfiguration> = {}): GameConfiguration {
    return {
        maxPlayers: 4,
        aiPlayerCount: 0,
        aiDifficulty: 'medium',
        startDate: new Date('2030-01-05'),
        endCondition: { type: 'lastPlayerStanding' },
        baseTimeRate: 1,
        startingTier: 'small',
        startingCapitalRange: [0, 0],
        startingEmployeeRange: [0, 0],
        initialAssetPrices: {
            stockIndex: 100,
            bondIndex: 100,
            goldPerOz: 2000,
            bitcoinPrice: 50000,
            realEstateIndex: 100
        },
        blackSwanMultiplier: 1,
        inflationVolatilityMultiplier: 1,
        btcPassiveAdoptionDailyK: 0.00042,
        wealthWeight: 0.7,
        humanityWeight: 0.3,
        ...overrides
    } as GameConfiguration;
}

function minimalSetup(): PlayerSetup {
    return {
        companyName: 'Test Co',
        industry: 'ai_ml',
        location: 'san_francisco',
        startingTier: 'small'
    };
}

describe('processRecurringAssetBuyWeekly', () => {
    it('skips an order when cash is below that order full amount', () => {
        const state = createInitialGameState(minimalConfig(), minimalSetup(), 'p1');
        const company = state.companies.values().next().value!;
        company.isAI = false;
        const cashBefore = company.cash;
        company.recurringAssetBuys = [{ asset: 'gold', amount: cashBefore + 1 }];
        processRecurringAssetBuyWeekly(company, state);
        expect(company.cash).toBe(cashBefore);
        expect(company.recurringAssetBuys).toHaveLength(1);
    });

    it('executes multiple orders when cash covers each', () => {
        const state = createInitialGameState(minimalConfig(), minimalSetup(), 'p1');
        state.currentDate = new Date('2030-01-12');
        const company = state.companies.values().next().value!;
        company.isAI = false;
        company.cash = 500_000;
        const goldBefore = company.portfolio.gold;
        const stockBefore = company.portfolio.stock_index;
        company.recurringAssetBuys = [
            { asset: 'gold', amount: 10_000 },
            { asset: 'stock_index', amount: 15_000 }
        ];
        processRecurringAssetBuyWeekly(company, state);
        expect(company.portfolio.gold).toBeGreaterThan(goldBefore);
        expect(company.portfolio.stock_index).toBeGreaterThan(stockBefore);
        expect(company.recurringBuyYearRollup?.yearKey).toBe('2030');
        expect(company.recurringBuyYearRollup?.totalSpent).toBeGreaterThan(0);
        expect(company.recurringBuyYearRollup?.spentByAsset.gold).toBeGreaterThan(0);
        expect(company.recurringBuyYearRollup?.spentByAsset.stock_index).toBeGreaterThan(0);
    });

    it('emits one year summary listing all assets when simulated year changes', () => {
        const state = createInitialGameState(minimalConfig(), minimalSetup(), 'p1');
        state.currentDate = new Date('2031-03-02');
        const company = state.companies.values().next().value!;
        company.isAI = false;
        company.recurringBuyYearRollup = {
            yearKey: '2030',
            totalSpent: 30_000,
            spentByAsset: { gold: 10_000, stock_index: 20_000 }
        };
        company.recurringAssetBuys = undefined;
        processRecurringAssetBuyWeekly(company, state);
        const summary = state.eventLog.filter(e => e.type === 'recurring_buy_year_summary');
        expect(summary).toHaveLength(1);
        expect(summary[0].title).toBe('Recurring buy summary');
        expect(summary[0].description).toBe(
            'For 2030 weekly auto-buys bought\n$20,000 in Global Stock Index\n$10,000 in Gold'
        );
        expect((summary[0].data as { totalSpent?: number }).totalSpent).toBe(30_000);
        expect(company.recurringBuyYearRollup).toEqual({
            yearKey: '2031',
            totalSpent: 0,
            spentByAsset: {}
        });
    });

    it('uses compact M/B/T style in year summary for very large per-asset spend', () => {
        const state = createInitialGameState(minimalConfig(), minimalSetup(), 'p1');
        state.currentDate = new Date('2031-01-02');
        const company = state.companies.values().next().value!;
        company.isAI = false;
        company.recurringBuyYearRollup = {
            yearKey: '2030',
            totalSpent: 1_481_808_459,
            spentByAsset: { bitcoin: 1_481_808_459 }
        };
        processRecurringAssetBuyWeekly(company, state);
        const summary = state.eventLog.filter(e => e.type === 'recurring_buy_year_summary');
        expect(summary[0].description).toContain('$1.48B');
        expect(summary[0].description).toContain('in Bitcoin');
    });

    it('removes only the invalid asset order under bitcoin standard', () => {
        const state = createInitialGameState(minimalConfig(), minimalSetup(), 'p1');
        state.currentDate = new Date('2030-01-12');
        state.macro.monetaryStandard = 'bitcoin';
        const company = state.companies.values().next().value!;
        company.isAI = false;
        company.cash = 500_000;
        company.recurringAssetBuys = [
            { asset: 'bitcoin', amount: 10_000 },
            { asset: 'gold', amount: 5_000 }
        ];
        processRecurringAssetBuyWeekly(company, state);
        expect(company.recurringAssetBuys?.map(o => o.asset)).toEqual(['gold']);
    });
});

describe('normalizeCompanyRecurringFields', () => {
    it('migrates legacy recurringAssetBuy and monthly rollup to year rollup', () => {
        const company = {
            recurringAssetBuy: { asset: 'gold' as const, amount: 100 },
            recurringBuyMonthRollup: { monthKey: '2030-06', spent: 500, asset: 'gold' as const }
        } as unknown as Company & { recurringBuyMonthRollup?: { monthKey: string; spent: number; asset: string } };
        normalizeCompanyRecurringFields(company);
        expect(company.recurringAssetBuys).toEqual([{ asset: 'gold', amount: 100 }]);
        expect(company.recurringAssetBuy).toBeUndefined();
        expect(company.recurringBuyYearRollup).toEqual({
            yearKey: '2030',
            totalSpent: 500,
            spentByAsset: { gold: 500 }
        });
        expect(
            (company as Company & { recurringBuyMonthRollup?: unknown }).recurringBuyMonthRollup
        ).toBeUndefined();
    });
});
