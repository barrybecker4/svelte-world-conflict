import { describe, it, expect, vi } from 'vitest';
import { calculateDailyRevenue } from '../revenue';
import { calculateDailyCosts } from '../costs';
import { makeCompany, makeWeeklyBudget } from '../../testUtils/factories';
import { createInitialMacroState } from '#lib/game/state/initialMacroState.js';
import type { GameConfiguration } from '#lib/game/types.js';

function minimalConfig(): GameConfiguration {
    return {
        maxPlayers: 4,
        aiPlayerCount: 0,
        aiDifficulty: 'medium',
        startDate: new Date('2030-01-01'),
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
        humanityWeight: 0.3
    } as GameConfiguration;
}

describe('aiPresetAnnualRevenueFloor', () => {
    it('raises operating revenue to the preset floor for megacap-style AI companies', () => {
        const macro = createInitialMacroState(minimalConfig());
        const floorAnnual = 1_000_000_000_000;
        const company = makeCompany({
            industry: 'consumer_tech',
            location: 'new_york',
            marketShare: 11.5,
            productQuality: 84,
            brandStrength: 93,
            humanEmployees: 1_500_000,
            humanWorkforce: { count: 1_500_000, averageSalary: 110_000 * 1.3 },
            trailingAnnualRevenue: floorAnnual,
            aiPresetAnnualRevenueFloor: floorAnnual,
            weeklyBudget: makeWeeklyBudget({ engineeringPercent: 5, manufacturingPercent: 5 })
        });

        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const daily = calculateDailyRevenue(company, macro);
        vi.restoreAllMocks();

        expect(daily).toBeGreaterThan((floorAnnual / 365) * 0.95);
    });

    it('keeps pre-tax cash flow roughly non-catastrophic at day one for Amazon-scale preset', () => {
        const macro = createInitialMacroState(minimalConfig());
        const floorAnnual = 1_000_000_000_000;
        const averageSalary = 110_000 * 1.3;
        const payroll = (1_500_000 * averageSalary) / 365;
        const infrastructure = (1_500_000 * averageSalary * 0.38) / 365;
        const company = makeCompany({
            industry: 'consumer_tech',
            location: 'new_york',
            marketShare: 11.5,
            productQuality: 84,
            brandStrength: 93,
            humanEmployees: 1_500_000,
            humanWorkforce: { count: 1_500_000, averageSalary },
            trailingAnnualRevenue: floorAnnual,
            aiPresetAnnualRevenueFloor: floorAnnual,
            weeklyBudget: makeWeeklyBudget({ engineeringPercent: 5, manufacturingPercent: 5 }),
            dailyCosts: {
                payroll,
                aiServices: 0,
                infrastructure,
                debtService: 0,
                rdSpend: 0,
                marketingSpend: 0,
                total: payroll + infrastructure
            }
        });

        vi.spyOn(Math, 'random').mockReturnValue(0.5);
        const daily = calculateDailyRevenue(company, macro);
        const costs = calculateDailyCosts(company, macro);
        vi.restoreAllMocks();

        expect(daily - costs.total).toBeGreaterThan(-50_000_000);
    });
});
