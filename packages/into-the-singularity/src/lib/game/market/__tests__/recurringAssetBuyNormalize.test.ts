import { describe, it, expect } from 'vitest';
import type { Company } from '#lib/game/types.js';
import { normalizeCompanyRecurringFields } from '../recurringAssetBuyNormalize';

function minimalCompany(overrides: Partial<Company> = {}): Company {
    return {
        id: 'c1',
        name: 'Co',
        recurringAssetBuys: undefined,
        ...overrides
    } as Company;
}

describe('normalizeCompanyRecurringFields', () => {
    it('migrates legacy recurringAssetBuy to recurringAssetBuys', () => {
        const company = minimalCompany({
            recurringAssetBuy: { asset: 'gold', amount: 100 }
        } as Company & { recurringAssetBuy: { asset: 'gold'; amount: number } });
        normalizeCompanyRecurringFields(company);
        expect(company.recurringAssetBuys).toEqual([{ asset: 'gold', amount: 100 }]);
        expect((company as { recurringAssetBuy?: unknown }).recurringAssetBuy).toBeUndefined();
    });

    it('maps YYYY-MM month rollup key to calendar year', () => {
        const company = minimalCompany({
            recurringBuyMonthRollup: { monthKey: '2030-04', totalSpent: 500, spentByAsset: { gold: 500 } }
        } as unknown as Company);
        normalizeCompanyRecurringFields(company);
        expect(company.recurringBuyYearRollup).toEqual({
            yearKey: '2030',
            totalSpent: 500,
            spentByAsset: { gold: 500 }
        });
    });

    it('uses current calendar year when monthKey is neither YYYY-MM nor length 4', () => {
        const company = minimalCompany({
            recurringBuyMonthRollup: { monthKey: 'bad', totalSpent: 1, spentByAsset: {} }
        } as unknown as Company);
        const expectedYear = String(new Date().getFullYear());
        normalizeCompanyRecurringFields(company);
        expect(company.recurringBuyYearRollup?.yearKey).toBe(expectedYear);
    });

    it('migrates year rollup spent + asset fields to totalSpent and spentByAsset', () => {
        const company = minimalCompany({
            recurringBuyYearRollup: { yearKey: '2031', spent: 200, asset: 'stock_index' }
        } as unknown as Company);
        normalizeCompanyRecurringFields(company);
        expect(company.recurringBuyYearRollup).toEqual({
            yearKey: '2031',
            totalSpent: 200,
            spentByAsset: { stock_index: 200 }
        });
    });

    it('is idempotent when rollup already has totalSpent and spentByAsset', () => {
        const rollup = { yearKey: '2032', totalSpent: 50, spentByAsset: { gold: 50 } as const };
        const company = minimalCompany({ recurringBuyYearRollup: { ...rollup } });
        normalizeCompanyRecurringFields(company);
        normalizeCompanyRecurringFields(company);
        expect(company.recurringBuyYearRollup).toEqual(rollup);
    });
});
