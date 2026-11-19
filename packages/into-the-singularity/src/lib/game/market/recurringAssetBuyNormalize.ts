import type { Company } from '#lib/game/types.js';
import type { TradableAsset } from '#lib/game/types/events/index.js';

type LegacyMonthRollup = {
    monthKey?: string;
    totalSpent?: number;
    spent?: number;
    spentByAsset?: Partial<Record<TradableAsset, number>>;
    asset?: TradableAsset;
};

function yearKeyFromDate(date: Date): string {
    return String(date.getFullYear());
}

/** Migrate legacy single-asset fields, monthly rollup, and old rollup shapes after load from storage. */
export function normalizeCompanyRecurringFields(company: Company): void {
    const legacyBuy = company.recurringAssetBuy;
    if (legacyBuy && typeof legacyBuy.asset === 'string' && typeof legacyBuy.amount === 'number') {
        if (!company.recurringAssetBuys?.length) {
            company.recurringAssetBuys = [{ asset: legacyBuy.asset, amount: legacyBuy.amount }];
        }
        delete company.recurringAssetBuy;
    }
    if (company.recurringAssetBuys?.length === 0) {
        company.recurringAssetBuys = undefined;
    }

    const withLegacyMonth = company as Company & { recurringBuyMonthRollup?: LegacyMonthRollup };
    const legacyMonth = withLegacyMonth.recurringBuyMonthRollup;
    if (legacyMonth && typeof legacyMonth.monthKey === 'string') {
        const yearKey = /^\d{4}-\d{2}$/.test(legacyMonth.monthKey)
            ? legacyMonth.monthKey.slice(0, 4)
            : legacyMonth.monthKey.length === 4
              ? legacyMonth.monthKey
              : yearKeyFromDate(new Date());
        let totalSpent = legacyMonth.totalSpent ?? 0;
        let spentByAsset: Partial<Record<TradableAsset, number>> =
            legacyMonth.spentByAsset && typeof legacyMonth.spentByAsset === 'object'
                ? { ...legacyMonth.spentByAsset }
                : {};
        if (typeof legacyMonth.spent === 'number') {
            totalSpent = legacyMonth.spent;
            spentByAsset = legacyMonth.asset && legacyMonth.spent > 0 ? { [legacyMonth.asset]: legacyMonth.spent } : {};
        }
        company.recurringBuyYearRollup = {
            yearKey,
            totalSpent,
            spentByAsset
        };
        delete withLegacyMonth.recurringBuyMonthRollup;
    }

    const r = company.recurringBuyYearRollup as
        | {
              yearKey?: string;
              totalSpent?: number;
              spent?: number;
              spentByAsset?: Partial<Record<TradableAsset, number>>;
              asset?: TradableAsset;
          }
        | undefined;
    if (!r || typeof r.yearKey !== 'string') return;

    if (typeof r.totalSpent === 'number' && r.spentByAsset && typeof r.spentByAsset === 'object') {
        return;
    }

    if (typeof r.spent === 'number') {
        const spent = r.spent;
        const asset = r.asset;
        company.recurringBuyYearRollup = {
            yearKey: r.yearKey,
            totalSpent: spent,
            spentByAsset: asset && spent > 0 ? { [asset]: spent } : {}
        };
        return;
    }

    if (typeof r.totalSpent === 'number') {
        company.recurringBuyYearRollup = {
            yearKey: r.yearKey,
            totalSpent: r.totalSpent,
            spentByAsset: {}
        };
    }
}
