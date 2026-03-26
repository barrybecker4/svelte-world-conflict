import type { InvestmentOrder, WeeklyBudget } from '$lib/game/types';
import { calculateCashRatio, getDifficultyMultiplier } from './percentages';
import type { AIDecisionContext } from '../shared/context';
import { buildEmergencyLiquidationOrders, buildPartialDeRiskOrders } from './investments/emergencyLiquidation';
import {
    AI_BITCOIN_STANDARD_CONVERSION_TAG,
    buildBitcoinStandardConversionOrder
} from './investments/bitcoinStandardConversion';

const MIN_ADOPTION_FOR_ANY_BITCOIN = 10;
const EASY_BITCOIN_ADOPTION_THRESHOLD = 10;
const MEDIUM_BITCOIN_ADOPTION_THRESHOLD = 2;
const HIGH_ADOPTION_THRESHOLD = 30;
const BITCOIN_PRIORITY_ADOPTION_THRESHOLD = 10;
const MIN_CASH_RATIO_TO_INVEST = 0.15;
const MIN_CASH_RATIO_TO_INVEST_HARD = 0.08;
const STOCK_BUY_SENTIMENT_THRESHOLD = 0.25;
const CASH_RATIO_SELL_THRESHOLD = 0.05;
const MIN_ORDER_AMOUNT = 50;

type SupportedAsset = 'bitcoin' | 'stock_index' | 'bond_index' | 'gold' | 'real_estate';

/** Smoothed 0..1 from adoption percent (smoothstep) to reduce cliff-only behavior. */
function smoothBitcoinAdoptionScale(macro: AIDecisionContext['macro']): number {
    const t = Math.max(0, Math.min(1, macro.bitcoinAdoption / 100));
    return t * t * (3 - 2 * t);
}

interface InvestmentState {
    orders: WeeklyBudget['investmentOrders'];
    investedAmount: number;
    maxInvestAmount: number;
}

function createBuyOrder(
    asset: SupportedAsset,
    amount: number,
    strategyTag?: InvestmentOrder['strategyTag']
): InvestmentOrder {
    return {
        asset,
        type: 'market',
        side: 'buy',
        amount,
        strategyTag
    };
}

function createSellOrder(asset: SupportedAsset, amount: number): InvestmentOrder {
    return {
        asset,
        type: 'market',
        side: 'sell',
        amount
    };
}

function getMinBitcoinShareOfCap(difficulty: AIDecisionContext['difficulty']): number {
    return difficulty === 'hard' ? 0.5 : 0.4;
}

function getInvestmentCapPercent(
    difficulty: AIDecisionContext['difficulty'],
    hasHighAdoption: boolean,
    hasBitcoinPriorityAdoption: boolean
): number {
    if (hasHighAdoption) {
        return getDifficultyMultiplier(difficulty, { easy: 0.1, medium: 0.2, hard: 0.42 });
    }

    if (hasBitcoinPriorityAdoption || difficulty === 'hard') {
        return getDifficultyMultiplier(difficulty, { easy: 0.08, medium: 0.16, hard: 0.4 });
    }

    return getDifficultyMultiplier(difficulty, { easy: 0.07, medium: 0.15, hard: 0.36 });
}

function canKeepInvesting(state: InvestmentState): boolean {
    return state.investedAmount < state.maxInvestAmount;
}

function addBuyOrder(
    context: AIDecisionContext,
    state: InvestmentState,
    asset: SupportedAsset,
    cashFraction: number,
    price: number,
    condition: boolean
): void {
    if (!condition) return;
    if (!canKeepInvesting(state)) return;
    if (price <= 0) return;

    const amount = Math.min(state.maxInvestAmount - state.investedAmount, context.company.cash * cashFraction);
    if (amount <= MIN_ORDER_AMOUNT) return;

    state.orders.push(createBuyOrder(asset, amount));
    state.investedAmount += amount;
}

function reserveBitcoinAllocation(
    context: AIDecisionContext,
    state: InvestmentState,
    hasBitcoinPriorityAdoption: boolean
): void {
    if (!hasBitcoinPriorityAdoption && context.difficulty !== 'hard') return;
    if ((context.macro.assetPrices.bitcoin ?? 0) <= 0) return;
    if (!canKeepInvesting(state)) return;

    const minShare = getMinBitcoinShareOfCap(context.difficulty);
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

    state.orders.push(createBuyOrder('bitcoin', shortfall));
    state.investedAmount += shortfall;
}

function maybeAddStarterBitcoinOrder(
    context: AIDecisionContext,
    state: InvestmentState,
    hasHighAdoption: boolean,
    hasBitcoinPriorityAdoption: boolean
): void {
    const { company, macro, difficulty } = context;
    if (company.portfolio.bitcoin !== 0) return;
    if ((macro.assetPrices.bitcoin ?? 0) <= 0) return;
    if (!canKeepInvesting(state)) return;
    if (macro.bitcoinAdoption < MIN_ADOPTION_FOR_ANY_BITCOIN && difficulty !== 'hard') return;

    const cashFraction = hasHighAdoption
        ? getDifficultyMultiplier(difficulty, { easy: 0.06, medium: 0.1, hard: 0.18 })
        : hasBitcoinPriorityAdoption || difficulty === 'hard'
          ? getDifficultyMultiplier(difficulty, { easy: 0.05, medium: 0.08, hard: 0.15 })
          : getDifficultyMultiplier(difficulty, { easy: 0.03, medium: 0.05, hard: 0.11 });

    addBuyOrder(context, state, 'bitcoin', cashFraction, macro.assetPrices.bitcoin, true);
}

function appendEasyInvestmentOrders(
    context: AIDecisionContext,
    state: InvestmentState,
    canOnlyBuyBitcoin: boolean,
    useStrongBitcoinFractions: boolean,
    adoptionPercent: number
): void {
    const { macro } = context;
    if (macro.bitcoinAdoption > EASY_BITCOIN_ADOPTION_THRESHOLD) {
        const bitcoinFraction = useStrongBitcoinFractions
            ? 0.08 + 0.08 * adoptionPercent
            : 0.03 + 0.04 * adoptionPercent;
        addBuyOrder(context, state, 'bitcoin', bitcoinFraction, macro.assetPrices.bitcoin, true);
    }

    if (canOnlyBuyBitcoin) return;

    addBuyOrder(
        context,
        state,
        'stock_index',
        0.08,
        macro.assetPrices.stockIndex,
        macro.marketSentiment > STOCK_BUY_SENTIMENT_THRESHOLD
    );
}

function appendMediumInvestmentOrders(
    context: AIDecisionContext,
    state: InvestmentState,
    canOnlyBuyBitcoin: boolean,
    useStrongBitcoinFractions: boolean,
    adoptionPercent: number
): void {
    const { macro } = context;
    if (macro.bitcoinAdoption > MEDIUM_BITCOIN_ADOPTION_THRESHOLD) {
        const bitcoinFraction = useStrongBitcoinFractions
            ? 0.12 + 0.12 * adoptionPercent
            : 0.06 + 0.06 * adoptionPercent;
        addBuyOrder(context, state, 'bitcoin', bitcoinFraction, macro.assetPrices.bitcoin, true);
    }

    if (!canOnlyBuyBitcoin) {
        addBuyOrder(
            context,
            state,
            'stock_index',
            0.06,
            macro.assetPrices.stockIndex,
            macro.marketSentiment > STOCK_BUY_SENTIMENT_THRESHOLD
        );
        addBuyOrder(context, state, 'gold', 0.03, macro.assetPrices.gold, macro.inflationRate > 0.05);
        addBuyOrder(
            context,
            state,
            'bond_index',
            0.02,
            macro.assetPrices.bondIndex,
            macro.monetaryStandard !== 'bitcoin'
        );
        addBuyOrder(context, state, 'real_estate', 0.03, macro.assetPrices.realEstate, macro.inflationRate > 0.04);
    }
}

function appendHardInvestmentOrders(
    context: AIDecisionContext,
    state: InvestmentState,
    canOnlyBuyBitcoin: boolean,
    useStrongBitcoinFractions: boolean,
    adoptionPercent: number
): void {
    const { macro } = context;
    const bitcoinFraction = useStrongBitcoinFractions
        ? 0.42 + 0.28 * adoptionPercent * adoptionPercent
        : 0.36 + 0.22 * adoptionPercent * adoptionPercent;
    addBuyOrder(context, state, 'bitcoin', bitcoinFraction, macro.assetPrices.bitcoin, true);

    if (canOnlyBuyBitcoin) return;

    addBuyOrder(
        context,
        state,
        'stock_index',
        0.04,
        macro.assetPrices.stockIndex,
        macro.marketSentiment > STOCK_BUY_SENTIMENT_THRESHOLD
    );
    addBuyOrder(context, state, 'gold', 0.02, macro.assetPrices.gold, macro.inflationRate > 0.05);
    addBuyOrder(context, state, 'real_estate', 0.02, macro.assetPrices.realEstate, macro.inflationRate > 0.04);
}

function appendDifficultyInvestmentOrders(
    context: AIDecisionContext,
    state: InvestmentState,
    canOnlyBuyBitcoin: boolean,
    useStrongBitcoinFractions: boolean,
    adoptionPercent: number
): void {
    if (context.difficulty === 'easy') {
        appendEasyInvestmentOrders(context, state, canOnlyBuyBitcoin, useStrongBitcoinFractions, adoptionPercent);
        return;
    }

    if (context.difficulty === 'medium') {
        appendMediumInvestmentOrders(context, state, canOnlyBuyBitcoin, useStrongBitcoinFractions, adoptionPercent);
        return;
    }

    appendHardInvestmentOrders(context, state, canOnlyBuyBitcoin, useStrongBitcoinFractions, adoptionPercent);
}

export function decideInvestments(context: AIDecisionContext): WeeklyBudget['investmentOrders'] {
    const conversionOrder = buildBitcoinStandardConversionOrder(context);
    if (conversionOrder != null) return [conversionOrder];

    const cashRatio = calculateCashRatio(context.company);
    if (cashRatio < CASH_RATIO_SELL_THRESHOLD) {
        return buildEmergencyLiquidationOrders(context);
    }

    const partialDeRiskOrders = buildPartialDeRiskOrders(context);

    const cashGate = context.difficulty === 'hard' ? MIN_CASH_RATIO_TO_INVEST_HARD : MIN_CASH_RATIO_TO_INVEST;
    if (cashRatio < cashGate) {
        return partialDeRiskOrders;
    }

    const hasHighAdoption = context.macro.bitcoinAdoption >= HIGH_ADOPTION_THRESHOLD;
    const hasBitcoinPriorityAdoption = context.macro.bitcoinAdoption >= BITCOIN_PRIORITY_ADOPTION_THRESHOLD;
    const investmentCapPercent = getInvestmentCapPercent(
        context.difficulty,
        hasHighAdoption,
        hasBitcoinPriorityAdoption
    );
    const investmentState: InvestmentState = {
        orders: [],
        investedAmount: 0,
        maxInvestAmount: context.company.cash * investmentCapPercent
    };

    maybeAddStarterBitcoinOrder(context, investmentState, hasHighAdoption, hasBitcoinPriorityAdoption);
    reserveBitcoinAllocation(context, investmentState, hasBitcoinPriorityAdoption);

    const useStrongBitcoinFractions = hasHighAdoption || hasBitcoinPriorityAdoption || context.difficulty === 'hard';
    const canOnlyBuyBitcoin = useStrongBitcoinFractions && cashRatio >= cashGate && cashRatio < 0.25;

    appendDifficultyInvestmentOrders(
        context,
        investmentState,
        canOnlyBuyBitcoin,
        useStrongBitcoinFractions,
        smoothBitcoinAdoptionScale(context.macro)
    );

    return [...partialDeRiskOrders, ...investmentState.orders];
}

export { AI_BITCOIN_STANDARD_CONVERSION_TAG };
