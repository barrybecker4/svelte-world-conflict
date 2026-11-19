import type { Company, GameState } from '#lib/game/types.js';
import type { TradableAsset } from '#lib/game/types/events/index.js';
import { v4 as uuidv4 } from 'uuid';
import { appendEvent } from '#lib/game/utils/eventLogUtils.js';
import { formatCompactCurrency } from '#lib/utils/compactNumberFormatting.js';
import { calculatePortfolioValue } from './investments';
import { getAssetName } from './assetLabels';
import { normalizeCompanyRecurringFields } from './recurringAssetBuyNormalize';

function yearKeyFromDate(date: Date): string {
    return String(date.getFullYear());
}

export function formatYearSummaryDescription(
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

export function refreshCompanyNetWorthFromState(company: Company, state: GameState): void {
    const portfolioValue = calculatePortfolioValue(company.portfolio, state.macro, state.companies);
    company.netWorth = company.cash + company.valuation + portfolioValue - (company.totalDebt ?? 0);
}

export function maybeEmitRecurringBuyYearSummary(company: Company, state: GameState): void {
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

export function bumpRecurringBuyYearRollup(
    company: Company,
    state: GameState,
    spent: number,
    asset: TradableAsset
): void {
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
