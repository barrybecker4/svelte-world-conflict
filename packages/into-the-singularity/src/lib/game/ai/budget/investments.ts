import { calculateCashRatio } from './percentages';
import {
    investmentProfileForStance,
    isBitcoinTreasuryCompany,
    treasuryFullBitcoinInvestRulesActive,
    usesHardBitcoinInvestmentRules,
    type AIDecisionContext
} from '../shared/context';
import {
    buildEmergencyLiquidationOrders,
    buildPartialDeRiskOrders,
    buildTreasuryBitcoinSolvencyOrders
} from './investments/emergencyLiquidation';
import {
    AI_BITCOIN_STANDARD_CONVERSION_TAG,
    buildBitcoinStandardConversionOrder
} from './investments/bitcoinStandardConversion';
import {
    CASH_RATIO_SELL_THRESHOLD,
    HIGH_ADOPTION_THRESHOLD,
    MIN_CASH_RATIO_TO_INVEST,
    MIN_CASH_RATIO_TO_INVEST_HARD,
    BITCOIN_ADOPTION_SIGNIFICANT_PCT
} from './investments/investmentConstants';
import {
    getInvestmentCapPercent,
    maybeAddStarterBitcoinOrder,
    reserveBitcoinAllocation,
    smoothBitcoinAdoptionScale,
    type InvestmentState
} from './investments/capacity';
import { appendDifficultyInvestmentOrders } from './investments/difficultyBranches';
import type { WeeklyBudget } from '#lib/game/types.js';

export function decideInvestments(context: AIDecisionContext): WeeklyBudget['investmentOrders'] {
    const conversionOrder = buildBitcoinStandardConversionOrder(context);
    if (conversionOrder != null) return [conversionOrder];

    const treasurySolvency = buildTreasuryBitcoinSolvencyOrders(context);
    if (treasurySolvency.length > 0) return treasurySolvency;

    const cashRatio = calculateCashRatio(context.company);
    if (cashRatio < CASH_RATIO_SELL_THRESHOLD) {
        return buildEmergencyLiquidationOrders(context);
    }

    const partialDeRiskOrders = buildPartialDeRiskOrders(context);

    const cashGate =
        context.difficulty === 'hard' || context.stance === 'maximalist'
            ? MIN_CASH_RATIO_TO_INVEST_HARD
            : MIN_CASH_RATIO_TO_INVEST;
    if (cashRatio < cashGate) {
        return partialDeRiskOrders;
    }

    const hasHighAdoption = context.macro.bitcoinAdoption >= HIGH_ADOPTION_THRESHOLD;
    const hasBitcoinPriorityAdoption = context.macro.bitcoinAdoption >= BITCOIN_ADOPTION_SIGNIFICANT_PCT;
    const investmentCapPercent = getInvestmentCapPercent(context, hasHighAdoption, hasBitcoinPriorityAdoption);
    const investmentState: InvestmentState = {
        orders: [],
        investedAmount: 0,
        maxInvestAmount: context.company.cash * investmentCapPercent
    };

    maybeAddStarterBitcoinOrder(context, investmentState, hasHighAdoption, hasBitcoinPriorityAdoption);
    reserveBitcoinAllocation(context, investmentState, hasBitcoinPriorityAdoption);

    const useStrongBitcoinFractions =
        hasHighAdoption || hasBitcoinPriorityAdoption || usesHardBitcoinInvestmentRules(context);
    const canOnlyBuyBitcoin = useStrongBitcoinFractions && cashRatio >= cashGate && cashRatio < 0.25;

    let investmentProfile = investmentProfileForStance(context.stance, context.profile);
    /** Early-game treasury: use medium asset-mix curve until adoption/years gate (hard profile alone is very BTC-heavy). */
    if (
        isBitcoinTreasuryCompany(context) &&
        !treasuryFullBitcoinInvestRulesActive(context) &&
        investmentProfile === 'hard'
    ) {
        investmentProfile = 'medium';
    }

    appendDifficultyInvestmentOrders(
        investmentProfile,
        context,
        investmentState,
        canOnlyBuyBitcoin,
        useStrongBitcoinFractions,
        smoothBitcoinAdoptionScale(context.macro)
    );

    return [...partialDeRiskOrders, ...investmentState.orders];
}

export { AI_BITCOIN_STANDARD_CONVERSION_TAG };
