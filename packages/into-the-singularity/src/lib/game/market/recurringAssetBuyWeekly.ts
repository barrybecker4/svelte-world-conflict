import type { Company, GameState, RecurringAssetBuyEntry } from '#lib/game/types.js';
import type { TradableAsset } from '#lib/game/types/events/index.js';
import { v4 as uuidv4 } from 'uuid';
import { appendEvent } from '#lib/game/utils/eventLogUtils.js';
import { executeImmediateAssetTrade } from './investments';
import { normalizeCompanyRecurringFields } from './recurringAssetBuyNormalize';
import {
    bumpRecurringBuyYearRollup,
    maybeEmitRecurringBuyYearSummary,
    refreshCompanyNetWorthFromState
} from './recurringBuyYearRollup';

export { normalizeCompanyRecurringFields } from './recurringAssetBuyNormalize';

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
            if (result.reason === 'insufficient_cash') continue;
            removeRecurringOrderForAsset(company, spec.asset);
            continue;
        }
        const spent = cashBefore - company.cash;
        if (spent <= 0) continue;
        bumpRecurringBuyYearRollup(company, state, spent, spec.asset);
        refreshCompanyNetWorthFromState(company, state);
    }
}
