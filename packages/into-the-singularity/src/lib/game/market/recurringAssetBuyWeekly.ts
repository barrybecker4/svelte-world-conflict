import type { Company, GameState, RecurringAssetBuyEntry } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
import { v4 as uuidv4 } from 'uuid';
import { appendEvent } from '$lib/game/utils/eventLogUtils';
import { formatCompactCurrency } from '$lib/utils/compactNumberFormatting';
import { calculatePortfolioValue, executeImmediateAssetTrade } from './investments';
import { getAssetName } from './MarketUpdater';

function yearKeyFromDate(date: Date): string {
    return String(date.getFullYear());
}

type LegacyMonthRollup = {
    monthKey?: string;
    totalSpent?: number;
    spent?: number;
    spentByAsset?: Partial<Record<TradableAsset, number>>;
    asset?: TradableAsset;
};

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

function getRecurringOrders(company: Company): RecurringAssetBuyEntry[] {
    normalizeCompanyRecurringFields(company);
    return company.recurringAssetBuys ?? [];
}

function removeRecurringOrderForAsset(company: Company, asset: TradableAsset): void {
    normalizeCompanyRecurringFields(company);
    if (!company.recurringAssetBuys?.length) return;
    company.recurringAssetBuys = company.recurringAssetBuys.filter(o => o.asset !== asset);
    if (company.recurringAssetBuys.length === 0) {
        company.recurringAssetBuys = undefined;
    }
}

function formatYearSummaryDescription(
    completedYearKey: string,
    spentByAsset: Partial<Record<TradableAsset, number>>
): string {
    const entries = (Object.entries(spentByAsset) as [TradableAsset, number][])
        .filter(([, v]) => typeof v === 'number' && v > 0)
        .sort((a, b) => getAssetName(a[0]).localeCompare(getAssetName(b[0])));
    const header = `For ${completedYearKey} weekly auto-buys bought`;
    if (entries.length === 0) {
        return `${header}\nNo spend recorded.`;
    }
    const lines = entries.map(([asset, amt]) => `${formatCompactCurrency(amt)} in ${getAssetName(asset)}`);
    return [header, ...lines].join('\n');
}

function refreshCompanyNetWorthFromState(company: Company, state: GameState): void {
    const portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
    company.netWorth = company.cash + company.valuation + portfolioValue - (company.totalDebt ?? 0);
}

function maybeEmitRecurringBuyYearSummary(company: Company, state: GameState): void {
    normalizeCompanyRecurringFields(company);
    const rollup = company.recurringBuyYearRollup;
    if (!rollup) return;
    const currentKey = yearKeyFromDate(state.currentDate);
    if (rollup.yearKey === currentKey) return;
    if (rollup.totalSpent > 0) {
        const completedLabel = rollup.yearKey;
        appendEvent(state, {
            id: uuidv4(),
            type: 'recurring_buy_year_summary',
            timestamp: new Date(state.currentDate),
            title: 'Recurring buy summary',
            description: formatYearSummaryDescription(completedLabel, rollup.spentByAsset),
            companyId: company.id,
            companyName: company.name,
            data: {
                totalSpent: rollup.totalSpent,
                spentByAsset: { ...rollup.spentByAsset },
                completedYearKey: rollup.yearKey
            }
        });
    }
    company.recurringBuyYearRollup = { yearKey: currentKey, totalSpent: 0, spentByAsset: {} };
}

function bumpRollup(company: Company, state: GameState, spent: number, asset: TradableAsset): void {
    const key = yearKeyFromDate(state.currentDate);
    let r = company.recurringBuyYearRollup;
    if (!r || r.yearKey !== key) {
        r = { yearKey: key, totalSpent: 0, spentByAsset: {} };
    }
    r.totalSpent += spent;
    const prev = r.spentByAsset[asset] ?? 0;
    r.spentByAsset[asset] = prev + spent;
    company.recurringBuyYearRollup = r;
}

/**
 * Clears recurring market buys for every company and logs one event per affected company (for toast).
 * Call when transitioning to Bitcoin standard; those auto-buys are not supported under that regime.
 */
export function cancelRecurringAssetBuysForBitcoinStandard(state: GameState): void {
    for (const company of state.companies.values()) {
        normalizeCompanyRecurringFields(company);
        if (!company.recurringAssetBuys?.length) continue;
        company.recurringAssetBuys = undefined;
        appendEvent(state, {
            id: uuidv4(),
            type: 'recurring_buys_cancelled_bitcoin_standard',
            timestamp: new Date(state.currentDate),
            title: 'Auto-buy cancelled',
            description: 'Recurring market buys were cancelled because the economy has moved to the Bitcoin standard.',
            companyId: company.id,
            companyName: company.name
        });
    }
}

/**
 * Run on each in-game weekly pass (Sunday). Emits at most one summary event per company when the
 * simulated calendar year changes, then runs each recurring buy if configured.
 */
export function processRecurringAssetBuyWeekly(company: Company, state: GameState): void {
    maybeEmitRecurringBuyYearSummary(company, state);
    if (company.isAI || company.status !== 'active') return;

    const orders = getRecurringOrders(company);
    if (orders.length === 0) return;

    for (const spec of orders) {
        if (spec.amount <= 0) continue;
        if (company.cash < spec.amount) continue;

        const cashBefore = company.cash;
        const result = executeImmediateAssetTrade(
            company,
            'buy',
            spec.asset,
            spec.amount,
            state.macro,
            state.companies
        );
        if (!result.success) {
            const err = (result.error ?? '').toLowerCase();
            if (err.includes('insufficient')) continue;
            removeRecurringOrderForAsset(company, spec.asset);
            continue;
        }
        const spent = cashBefore - company.cash;
        if (spent <= 0) continue;
        bumpRollup(company, state, spent, spec.asset);
        refreshCompanyNetWorthFromState(company, state);
    }
}
