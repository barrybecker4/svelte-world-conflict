import type { AiDifficulty, Company, GameState } from '#lib/game/types.js';
import { calculateCreditAvailability } from '#lib/game/market/loans.js';
import { originateLoan, payoffLoanById } from '#lib/game/market/companyLoanLifecycle.js';
import { getDeflationAdjustedBaselineSharePriceForWarning } from '#lib/game/company/purchasingPower.js';
import { calculateCashRatio, getDifficultyMultiplier } from './percentages';
import type { AIDecisionContext } from '../shared/context';
import { buildAIDecisionContext, isBitcoinTreasuryCompany } from '../shared/context';

const STOCK_BUYBACK_CASH_FRACTION = 0.15;

function shouldUseConservativeLoanPolicy(context: AIDecisionContext): boolean {
    return isBitcoinTreasuryCompany(context);
}

function shouldAiRequestLoan(context: AIDecisionContext): boolean {
    const { company, macro } = context;
    const cashRatio = calculateCashRatio(company);
    const isProfitable = company.dailyRevenue > company.dailyCosts.total;
    const conservativeLoanPolicy = shouldUseConservativeLoanPolicy(context);
    const maxCashRatioForBorrow = conservativeLoanPolicy ? 0.12 : 0.2;
    const minCashRatioForBorrow = conservativeLoanPolicy ? 0.01 : 0.02;
    if (cashRatio > 0.2) return false;
    if (!isProfitable) return false;
    if (cashRatio > maxCashRatioForBorrow) return false;
    if (cashRatio < minCashRatioForBorrow) return false;

    const debtRatio = company.valuation > 0 ? company.totalDebt / company.valuation : 0;
    if (debtRatio >= (conservativeLoanPolicy ? 0.08 : 0.2)) return false;

    const debtServiceRatio = company.dailyRevenue > 0 ? company.dailyCosts.debtService / company.dailyRevenue : 0;
    if (debtServiceRatio >= (conservativeLoanPolicy ? 0.08 : 0.15)) return false;
    if (macro.monetaryStandard === 'bitcoin') return false;

    const creditLine = company.creditLine ?? calculateCreditAvailability(company, macro);
    const creditUsed = company.creditUsed ?? 0;
    const remainingCredit = Math.max(0, creditLine - creditUsed);
    return remainingCredit > 0;
}

export function decideLoanRequest(context: AIDecisionContext): number {
    const { company, macro, difficulty } = context;
    if (!shouldAiRequestLoan(context)) return 0;

    const creditLine = company.creditLine ?? calculateCreditAvailability(company, macro);
    const creditUsed = company.creditUsed ?? 0;
    const remainingCredit = Math.max(0, creditLine - creditUsed);

    const conservativeLoanPolicy = shouldUseConservativeLoanPolicy(context);
    const requestAmount = remainingCredit * (conservativeLoanPolicy ? 0.08 : 0.15);
    let difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.2,
        medium: 0.35,
        hard: 0.5
    });

    if (
        difficulty === 'hard' &&
        context.activeCompanyCount > 1 &&
        context.netWorthRank > 1 &&
        context.leaderNetWorth > 0
    ) {
        const gapRatio = context.netWorthGapToLeader / context.leaderNetWorth;
        difficultyMultiplier *= 1 + Math.min(0.4, gapRatio * 0.5);
    }

    return requestAmount * difficultyMultiplier;
}

function pickSmallestPayableLoanId(company: Company): string | null {
    const loans = [...(company.activeLoans ?? [])].sort((a, b) => a.principalRemaining - b.principalRemaining);
    for (const L of loans) {
        if (L.principalRemaining <= company.cash) return L.id;
    }
    return null;
}

/**
 * After weekly budget is assigned, originate or pay off structured loans for AI companies.
 */
export function applyAiLoanFinancing(company: Company, state: GameState, difficulty: AiDifficulty): void {
    const context = buildAIDecisionContext(company, state, difficulty);
    const req = decideLoanRequest(context);
    if (req > 0) {
        const principal = Math.max(1, Math.floor(req));
        originateLoan(company, state.macro, principal, 5);
    }
    if (decideLoanRepayment(context) > 0) {
        const id = pickSmallestPayableLoanId(company);
        if (id) payoffLoanById(company, id);
    }
}

export function decideLoanRepayment(context: AIDecisionContext): number {
    const { company, difficulty } = context;
    if (company.totalDebt === 0) return 0;
    if (calculateCashRatio(company) < 0.2) return 0;

    const repaymentAmount = company.totalDebt * 0.1;
    let difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.05,
        medium: 0.1,
        hard: 0.15
    });

    if (difficulty === 'easy' && calculateCashRatio(company) > 0.35) {
        difficultyMultiplier *= 1.12;
    }

    return repaymentAmount * difficultyMultiplier;
}

function getSharePriceRatio(context: AIDecisionContext): number {
    const baselineSharePrice = getDeflationAdjustedBaselineSharePriceForWarning(
        context.company,
        context.macro,
        context.currentDate ?? new Date()
    );
    if (baselineSharePrice <= 0) return 1;
    return context.company.sharePrice / baselineSharePrice;
}

function applySharePriceMultiplier(amount: number, sharePriceRatio: number): number {
    if (sharePriceRatio < 0.4) return amount * 2.5;
    if (sharePriceRatio < 0.8) return amount * 1.5;
    return amount;
}

export function decideStockBuyback(context: AIDecisionContext): number {
    const { company, macro, difficulty } = context;
    if (macro.monetaryStandard !== 'bitcoin') return 0;
    if (company.sharePrice <= 0) return 0;
    if (company.cash <= 0) return 0;
    const sharePriceRatio = getSharePriceRatio(context);
    const minCashRatioForBuyback = sharePriceRatio < 0.18 ? 0.04 : 0.1;
    if (calculateCashRatio(company) < minCashRatioForBuyback) return 0;

    const surplusCash = company.cash * STOCK_BUYBACK_CASH_FRACTION;
    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.5,
        medium: 0.75,
        hard: 1.0
    });
    const baseAmount = surplusCash * difficultyMultiplier;

    return Math.max(0, Math.floor(applySharePriceMultiplier(baseAmount, sharePriceRatio)));
}
