import type { WeeklyBudget } from '#lib/game/types.js';
import { getDifficultyMultiplier } from '../percentages';
import {
    isBitcoinTreasuryCompany,
    isHardMaximalist,
    usesHardBitcoinInvestmentRules,
    type AIDecisionContext
} from '../../shared/context';
import { createMarketBuyOrder, type SupportedPortfolioAsset } from './orderHelpers';
import { BITCOIN_ADOPTION_SIGNIFICANT_PCT, MIN_ORDER_AMOUNT } from './investmentConstants';

const MAXIMALIST_MIN_BITCOIN_SHARE_OF_CAP = 0.7;
const HARD_MAXIMALIST_MIN_BITCOIN_SHARE_OF_CAP = 0.75;
/** Weekly invest cap multiplier for maximalist stance; result capped by MAX_MAXIMALIST_WEEKLY_INVEST_CAP. */
const MAXIMALIST_INVEST_CAP_MULTIPLIER = 1.125;
const MAX_MAXIMALIST_WEEKLY_INVEST_CAP = 0.48;
/** Stronger cap lift for hard + maximalist only (easy/medium maximalist keep values above). */
const HARD_MAXIMALIST_INVEST_CAP_MULTIPLIER = 1.2;
const MAX_HARD_MAXIMALIST_WEEKLY_INVEST_CAP = 0.52;

/** Smoothed 0..1 from adoption percent (smoothstep) to reduce cliff-only behavior. */
export function smoothBitcoinAdoptionScale(macro: AIDecisionContext['macro']): number {
    const t = Math.max(0, Math.min(1, macro.bitcoinAdoption / 100));
    return t * t * (3 - 2 * t);
}

export interface InvestmentState {
    orders: WeeklyBudget['investmentOrders'];
    investedAmount: number;
    maxInvestAmount: number;
}

export function getMinBitcoinShareOfCap(context: AIDecisionContext): number {
    if (isHardMaximalist(context)) return HARD_MAXIMALIST_MIN_BITCOIN_SHARE_OF_CAP;
    if (context.stance === 'maximalist') return MAXIMALIST_MIN_BITCOIN_SHARE_OF_CAP;
    return usesHardBitcoinInvestmentRules(context) ? 0.5 : 0.4;
}

export function getInvestmentCapPercent(
    context: AIDecisionContext,
    hasHighAdoption: boolean,
    hasBitcoinPriorityAdoption: boolean
): number {
    const { difficulty } = context;
    const strictBitcoinPath = hasBitcoinPriorityAdoption || usesHardBitcoinInvestmentRules(context);

    if (hasHighAdoption) {
        let pct = getDifficultyMultiplier(difficulty, { easy: 0.1, medium: 0.2, hard: 0.42 });
        if (context.stance === 'maximalist') {
            const mult = isHardMaximalist(context)
                ? HARD_MAXIMALIST_INVEST_CAP_MULTIPLIER
                : MAXIMALIST_INVEST_CAP_MULTIPLIER;
            const cap = isHardMaximalist(context)
                ? MAX_HARD_MAXIMALIST_WEEKLY_INVEST_CAP
                : MAX_MAXIMALIST_WEEKLY_INVEST_CAP;
            pct = Math.min(pct * mult, cap);
        }
        return Math.min(0.8, pct * (context.profile?.investmentCapMultiplier ?? 1));
    }

    if (strictBitcoinPath) {
        let pct = getDifficultyMultiplier(difficulty, { easy: 0.08, medium: 0.16, hard: 0.4 });
        if (context.stance === 'maximalist') {
            const mult = isHardMaximalist(context)
                ? HARD_MAXIMALIST_INVEST_CAP_MULTIPLIER
                : MAXIMALIST_INVEST_CAP_MULTIPLIER;
            const cap = isHardMaximalist(context)
                ? MAX_HARD_MAXIMALIST_WEEKLY_INVEST_CAP
                : MAX_MAXIMALIST_WEEKLY_INVEST_CAP;
            pct = Math.min(pct * mult, cap);
        }
        return Math.min(0.8, pct * (context.profile?.investmentCapMultiplier ?? 1));
    }

    return Math.min(
        0.8,
        getDifficultyMultiplier(difficulty, { easy: 0.07, medium: 0.15, hard: 0.36 }) *
            (context.profile?.investmentCapMultiplier ?? 1)
    );
}

export function canKeepInvesting(state: InvestmentState): boolean {
    return state.investedAmount < state.maxInvestAmount;
}

export function addBuyOrder(
    context: AIDecisionContext,
    state: InvestmentState,
    asset: SupportedPortfolioAsset,
    cashFraction: number,
    price: number,
    condition: boolean
): void {
    if (context.macro.monetaryStandard === 'bitcoin' && isBitcoinTreasuryCompany(context) && asset !== 'bitcoin') {
        return;
    }
    if (asset === 'bitcoin' && context.macro.monetaryStandard === 'bitcoin') return;
    if (!condition) return;
    if (!canKeepInvesting(state)) return;
    if (price <= 0) return;

    const amount = Math.min(state.maxInvestAmount - state.investedAmount, context.company.cash * cashFraction);
    if (amount <= MIN_ORDER_AMOUNT) return;

    state.orders.push(createMarketBuyOrder(asset, amount));
    state.investedAmount += amount;
}

export function reserveBitcoinAllocation(
    context: AIDecisionContext,
    state: InvestmentState,
    hasBitcoinPriorityAdoption: boolean
): void {
    if (context.macro.monetaryStandard === 'bitcoin') return;
    if (!hasBitcoinPriorityAdoption && !usesHardBitcoinInvestmentRules(context)) return;
    if ((context.macro.assetPrices.bitcoin ?? 0) <= 0) return;
    if (!canKeepInvesting(state)) return;

    const minShare = getMinBitcoinShareOfCap(context);
    const bitcoinOrderedAmount = state.orders
        .filter(order => order.asset === 'bitcoin' && order.side === 'buy')
        .reduce((sum, order) => sum + order.amount, 0);
    const reservedBitcoinAmount = state.maxInvestAmount * minShare;
    if (bitcoinOrderedAmount >= reservedBitcoinAmount) return;

    const shortfall = Math.min(
        reservedBitcoinAmount - bitcoinOrderedAmount,
        state.maxInvestAmount - state.investedAmount,
        context.company.cash * 0.5
    );
    if (shortfall < MIN_ORDER_AMOUNT) return;

    state.orders.push(createMarketBuyOrder('bitcoin', shortfall));
    state.investedAmount += shortfall;
}

export function maybeAddStarterBitcoinOrder(
    context: AIDecisionContext,
    state: InvestmentState,
    hasHighAdoption: boolean,
    hasBitcoinPriorityAdoption: boolean
): void {
    const { company, macro, difficulty } = context;
    if (macro.monetaryStandard === 'bitcoin') return;
    const strictBitcoin = hasBitcoinPriorityAdoption || usesHardBitcoinInvestmentRules(context);
    if (company.portfolio.bitcoin !== 0) return;
    if ((macro.assetPrices.bitcoin ?? 0) <= 0) return;
    if (!canKeepInvesting(state)) return;
    if (macro.bitcoinAdoption < BITCOIN_ADOPTION_SIGNIFICANT_PCT && !usesHardBitcoinInvestmentRules(context)) return;

    const cashFraction = hasHighAdoption
        ? getDifficultyMultiplier(difficulty, { easy: 0.06, medium: 0.1, hard: 0.18 })
        : strictBitcoin
          ? getDifficultyMultiplier(difficulty, { easy: 0.05, medium: 0.08, hard: 0.15 })
          : getDifficultyMultiplier(difficulty, { easy: 0.03, medium: 0.05, hard: 0.11 });

    addBuyOrder(context, state, 'bitcoin', cashFraction, macro.assetPrices.bitcoin, true);
}
