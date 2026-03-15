import type { InvestmentOrder, WeeklyBudget } from '$lib/game/types';
import { addDays } from '$lib/game/utils/dateUtils';
import { calculateCashRatio, getDifficultyMultiplier } from './percentages';
import type { AIDecisionContext } from '../shared/context';

const MIN_CASH_FOR_BITCOIN_STANDARD_CONVERSION = 1000;
const BITCOIN_STANDARD_CONVERSION_FRACTION = 0.7;
const MIN_ADOPTION_FOR_ANY_BITCOIN = 10;
const EASY_BITCOIN_ADOPTION_THRESHOLD = 10;
const MEDIUM_BITCOIN_ADOPTION_THRESHOLD = 2;
const HIGH_ADOPTION_THRESHOLD = 30;
const BITCOIN_PRIORITY_ADOPTION_THRESHOLD = 10;
const MIN_BITCOIN_SHARE_OF_CAP = 0.4;
const MIN_CASH_RATIO_TO_INVEST = 0.15;
const MIN_CASH_RATIO_TO_INVEST_HARD = 0.08;
const STOCK_BUY_SENTIMENT_THRESHOLD = 0.25;
const CASH_RATIO_SELL_THRESHOLD = 0.05;
const SELL_FRACTION_WHEN_CASH_POOR = 0.25;
const MIN_ORDER_AMOUNT = 50;
const BITCOIN_STANDARD_CONVERSION_TAG = 'ai_bitcoin_standard_conversion';

type SupportedAsset = 'bitcoin' | 'stock_index' | 'bond_index' | 'gold' | 'real_estate';

interface InvestmentState {
    orders: WeeklyBudget['investmentOrders'];
    investedAmount: number;
    maxInvestAmount: number;
}

function simpleHash(value: string): number {
    let hash = 0;

    for (let index = 0; index < value.length; index += 1) {
        hash = ((hash << 5) - hash + value.charCodeAt(index)) | 0;
    }

    return Math.abs(hash);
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

function getBitcoinStandardTriggerDate(context: AIDecisionContext): Date | null {
    const bitcoinStandardCascade = context.macro.pendingCascades?.find(
        (cascade) => cascade.eventId === 'bitcoin_standard'
    );
    const rawTriggerDate = bitcoinStandardCascade?.triggerDate;
    if (rawTriggerDate == null) return null;

    const triggerDate =
        rawTriggerDate instanceof Date ? rawTriggerDate : new Date(rawTriggerDate as string);
    if (Number.isNaN(triggerDate.getTime())) return null;

    return triggerDate;
}

function hasBitcoinStandardConversionCompleted(company: AIDecisionContext['company']): boolean {
    return company.aiState?.bitcoinStandardConversionCompleted === true;
}

function buildBitcoinStandardConversionOrder(context: AIDecisionContext): InvestmentOrder | null {
    const { company, macro, currentDate } = context;
    if (!macro.occurredEventIds?.includes('bitcoin_standard_approaching')) return null;
    if (macro.monetaryStandard === 'bitcoin') return null;
    if ((macro.assetPrices.bitcoin ?? 0) <= 0) return null;
    if (company.cash < MIN_CASH_FOR_BITCOIN_STANDARD_CONVERSION) return null;
    if (currentDate == null) return null;
    if (hasBitcoinStandardConversionCompleted(company)) return null;

    const triggerDate = getBitcoinStandardTriggerDate(context);
    if (triggerDate == null) return null;

    const approachDate = addDays(triggerDate, -26 * 7);
    const weekIndex = simpleHash(company.id) % 26;
    const companyConversionDate = addDays(approachDate, weekIndex * 7);
    if (currentDate < companyConversionDate) return null;

    const conversionAmount = company.cash * BITCOIN_STANDARD_CONVERSION_FRACTION;
    if (conversionAmount <= MIN_CASH_FOR_BITCOIN_STANDARD_CONVERSION) return null;

    return createBuyOrder('bitcoin', conversionAmount, BITCOIN_STANDARD_CONVERSION_TAG);
}

function pushSellOrder(
    orders: WeeklyBudget['investmentOrders'],
    amountHeld: number,
    price: number,
    asset: SupportedAsset
): void {
    if (amountHeld <= 0) return;
    if (price <= 0) return;

    const quantityToSell = Math.floor(amountHeld * SELL_FRACTION_WHEN_CASH_POOR);
    if (quantityToSell <= 0) return;

    orders.push(createSellOrder(asset, quantityToSell));
}

function buildEmergencyLiquidationOrders(context: AIDecisionContext): WeeklyBudget['investmentOrders'] {
    const { company, macro } = context;
    const orders: WeeklyBudget['investmentOrders'] = [];
    const portfolio = company.portfolio;

    pushSellOrder(orders, portfolio.stock_index, macro.assetPrices.stockIndex, 'stock_index');
    pushSellOrder(orders, portfolio.gold, macro.assetPrices.gold, 'gold');
    pushSellOrder(orders, portfolio.bond_index, macro.assetPrices.bondIndex, 'bond_index');
    pushSellOrder(orders, portfolio.real_estate, macro.assetPrices.realEstate, 'real_estate');

    const hasLiquidNonBitcoinAssets =
        portfolio.stock_index > 0 ||
        portfolio.gold > 0 ||
        portfolio.bond_index > 0 ||
        portfolio.real_estate > 0;
    if (hasLiquidNonBitcoinAssets) return orders;

    pushSellOrder(orders, portfolio.bitcoin, macro.assetPrices.bitcoin, 'bitcoin');
    return orders;
}

function getInvestmentCapPercent(
    difficulty: AIDecisionContext['difficulty'],
    hasHighAdoption: boolean,
    hasBitcoinPriorityAdoption: boolean
): number {
    if (hasHighAdoption) {
        return getDifficultyMultiplier(difficulty, { easy: 0.1, medium: 0.2, hard: 0.35 });
    }

    if (hasBitcoinPriorityAdoption || difficulty === 'hard') {
        return getDifficultyMultiplier(difficulty, { easy: 0.08, medium: 0.16, hard: 0.32 });
    }

    return getDifficultyMultiplier(difficulty, { easy: 0.07, medium: 0.15, hard: 0.28 });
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

    const amount = Math.min(
        state.maxInvestAmount - state.investedAmount,
        context.company.cash * cashFraction
    );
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

    const bitcoinOrderedAmount = state.orders
        .filter((order) => order.asset === 'bitcoin' && order.side === 'buy')
        .reduce((sum, order) => sum + order.amount, 0);
    const reservedBitcoinAmount = state.maxInvestAmount * MIN_BITCOIN_SHARE_OF_CAP;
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
        ? getDifficultyMultiplier(difficulty, { easy: 0.06, medium: 0.1, hard: 0.15 })
        : hasBitcoinPriorityAdoption || difficulty === 'hard'
          ? getDifficultyMultiplier(difficulty, { easy: 0.05, medium: 0.08, hard: 0.12 })
          : getDifficultyMultiplier(difficulty, { easy: 0.03, medium: 0.05, hard: 0.08 });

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
        addBuyOrder(
            context,
            state,
            'real_estate',
            0.03,
            macro.assetPrices.realEstate,
            macro.inflationRate > 0.04
        );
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
        ? 0.35 + 0.25 * adoptionPercent * adoptionPercent
        : 0.3 + 0.2 * adoptionPercent * adoptionPercent;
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
    addBuyOrder(
        context,
        state,
        'real_estate',
        0.02,
        macro.assetPrices.realEstate,
        macro.inflationRate > 0.04
    );
}

function appendDifficultyInvestmentOrders(
    context: AIDecisionContext,
    state: InvestmentState,
    canOnlyBuyBitcoin: boolean,
    useStrongBitcoinFractions: boolean,
    adoptionPercent: number
): void {
    if (context.difficulty === 'easy') {
        appendEasyInvestmentOrders(
            context,
            state,
            canOnlyBuyBitcoin,
            useStrongBitcoinFractions,
            adoptionPercent
        );
        return;
    }

    if (context.difficulty === 'medium') {
        appendMediumInvestmentOrders(
            context,
            state,
            canOnlyBuyBitcoin,
            useStrongBitcoinFractions,
            adoptionPercent
        );
        return;
    }

    appendHardInvestmentOrders(
        context,
        state,
        canOnlyBuyBitcoin,
        useStrongBitcoinFractions,
        adoptionPercent
    );
}

export function decideInvestments(context: AIDecisionContext): WeeklyBudget['investmentOrders'] {
    const conversionOrder = buildBitcoinStandardConversionOrder(context);
    if (conversionOrder != null) return [conversionOrder];

    const cashRatio = calculateCashRatio(context.company);
    if (cashRatio < CASH_RATIO_SELL_THRESHOLD) {
        return buildEmergencyLiquidationOrders(context);
    }

    const cashGate =
        context.difficulty === 'hard' ? MIN_CASH_RATIO_TO_INVEST_HARD : MIN_CASH_RATIO_TO_INVEST;
    if (cashRatio < cashGate) return [];

    const hasHighAdoption = context.macro.bitcoinAdoption >= HIGH_ADOPTION_THRESHOLD;
    const hasBitcoinPriorityAdoption =
        context.macro.bitcoinAdoption >= BITCOIN_PRIORITY_ADOPTION_THRESHOLD;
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

    maybeAddStarterBitcoinOrder(
        context,
        investmentState,
        hasHighAdoption,
        hasBitcoinPriorityAdoption
    );
    reserveBitcoinAllocation(context, investmentState, hasBitcoinPriorityAdoption);

    const useStrongBitcoinFractions =
        hasHighAdoption || hasBitcoinPriorityAdoption || context.difficulty === 'hard';
    const canOnlyBuyBitcoin =
        useStrongBitcoinFractions && cashRatio >= cashGate && cashRatio < 0.25;

    appendDifficultyInvestmentOrders(
        context,
        investmentState,
        canOnlyBuyBitcoin,
        useStrongBitcoinFractions,
        context.macro.bitcoinAdoption / 100
    );

    return investmentState.orders;
}

export const AI_BITCOIN_STANDARD_CONVERSION_TAG = BITCOIN_STANDARD_CONVERSION_TAG;
