// AI decision heuristics

import type { Company, WeeklyBudget, GameState, AiDifficulty } from '../types';
import { calculateCreditAvailability } from '$lib/game/market/loans';
import {
    getWeeklyFinancials,
    isInHiringDistress,
    buildDistressLayoffPlan,
    emptyHiringPlan,
    addAssistantHiring,
    addWorkerHiring,
    addManagerHiring,
    addExecutiveHiring,
    addHumanHiring,
    applyHiringPlanMultiplier,
} from './aiHiring';

export type AIDifficulty = AiDifficulty;

export interface AIDecisionContext {
    company: Company;
    macro: GameState['macro'];
    otherCompanies: Company[];
    gameYear: number;
    difficulty: AiDifficulty;
}

/**
 * Calculate cash ratio for a company
 */
export function calculateCashRatio(company: Company): number {
    if (company.valuation === 0) return 0;
    return company.cash / company.valuation;
}

/**
 * Get difficulty multiplier
 */
export function getDifficultyMultiplier(
    difficulty: AiDifficulty,
    multipliers: Record<AiDifficulty, number>
): number {
    return multipliers[difficulty];
}

/**
 * Decide R&D percentage based on strategy
 */
export function decideRDPercent(context: AIDecisionContext): number {
    const { company, macro, difficulty } = context;

    // Base R&D based on industry
    let baseRD = 20; // Default 20%

    // High-tech industries invest more in R&D
    if (['ai_ml', 'biotech', 'semiconductors'].includes(company.industry)) {
        baseRD = 35;
    } else if (['robotics', 'energy'].includes(company.industry)) {
        baseRD = 30;
    }

    // Increase R&D if behind in tech
    if (company.techState.unlockedMilestones.length < macro.achievedMilestones.length * 0.5) {
        baseRD += 15;
    }

    // Increase R&D if cash rich
    const cashRatio = calculateCashRatio(company);
    if (cashRatio > 0.3) {
        baseRD += 10;
    }

    // Decrease R&D if cash poor
    if (cashRatio < 0.1) {
        baseRD -= 15;
    }

    // Difficulty adjustments
    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.8,
        medium: 1.0,
        hard: 1.2,
    });

    return Math.max(0, Math.min(100, baseRD * difficultyMultiplier));
}

/**
 * Decide marketing percentage
 */
export function decideMarketingPercent(context: AIDecisionContext): number {
    const { company, difficulty } = context;

    let baseMarketing = 15;

    // Consumer-facing industries market more
    if (['consumer_tech', 'finance'].includes(company.industry)) {
        baseMarketing = 25;
    }

    // Increase if brand is weak
    if (company.brandStrength < 50) {
        baseMarketing += 10;
    }

    // Decrease if cash poor
    const cashRatio = calculateCashRatio(company);
    if (cashRatio < 0.1) {
        baseMarketing -= 10;
    }

    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.9,
        medium: 1.0,
        hard: 1.1,
    });

    return Math.max(0, Math.min(100, baseMarketing * difficultyMultiplier));
}

/**
 * Decide lobbying percentage
 */
export function decideLobbyingPercent(context: AIDecisionContext): number {
    const { company, macro, difficulty } = context;

    let baseLobbying = 5;

    // Industries with high regulatory exposure lobby more
    const regExposure = macro.regulatoryEnvironment[company.industry];
    if (regExposure > 0.7) {
        baseLobbying = 15;
    } else if (regExposure > 0.5) {
        baseLobbying = 10;
    }

    // Increase if political stability is low
    if (macro.politicalStability < 50) {
        baseLobbying += 5;
    }

    // Only lobby if cash rich
    const cashRatio = calculateCashRatio(company);
    if (cashRatio < 0.15) {
        baseLobbying = 0;
    }

    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.5,
        medium: 1.0,
        hard: 1.5,
    });

    return Math.max(0, Math.min(100, baseLobbying * difficultyMultiplier));
}

/**
 * Decide hiring plan
 */
export function decideHiringPlan(context: AIDecisionContext): WeeklyBudget['hiringPlan'] {
    const { company, gameYear, difficulty } = context;
    const financials = getWeeklyFinancials(company);

    if (isInHiringDistress(financials, company)) {
        return buildDistressLayoffPlan(company);
    }

    const plan = emptyHiringPlan();
    addAssistantHiring(plan, gameYear, company);
    addWorkerHiring(plan, gameYear, company);
    addManagerHiring(plan, gameYear, company);
    addExecutiveHiring(plan, gameYear, company);
    addHumanHiring(plan, financials, company);

    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.7,
        medium: 1.0,
        hard: 1.3,
    });
    applyHiringPlanMultiplier(plan, difficultyMultiplier);

    return plan;
}

/**
 * Decide investment orders
 */
export function decideInvestments(context: AIDecisionContext): WeeklyBudget['investmentOrders'] {
    const { company, macro, difficulty } = context;

    const orders: WeeklyBudget['investmentOrders'] = [];

    // Only invest if cash rich
    const cashRatio = calculateCashRatio(company);
    if (cashRatio < 0.15) {
        return orders;
    }

    // Invest in Bitcoin if adoption is rising
    if (macro.bitcoinAdoption > 0.3 && macro.assetPrices.bitcoin > 0) {
        const btcAmount = company.cash * 0.1; // 10% of cash
        orders.push({
            asset: 'bitcoin',
            type: 'market',
            side: 'buy',
            amount: btcAmount,
        });
    }

    // Invest in stocks if market sentiment is positive (0-1 scale)
    if (macro.marketSentiment > 0.2) {
        const stockAmount = company.cash * 0.15;
        orders.push({
            asset: 'stock_index',
            type: 'market',
            side: 'buy',
            amount: stockAmount,
        });
    }

    // Difficulty adjustments
    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.5,
        medium: 1.0,
        hard: 1.5,
    });

    for (const order of orders) {
        order.amount *= difficultyMultiplier;
    }

    return orders;
}

/**
 * Decide loan request
 */
export function decideLoanRequest(context: AIDecisionContext): number {
    const { company, macro, difficulty } = context;

    // Only take loans if cash poor and profitable
    const cashRatio = calculateCashRatio(company);
    const isProfitable = company.dailyRevenue > company.dailyCosts.total;

    if (cashRatio > 0.2 || !isProfitable) {
        return 0;
    }

    const availableCredit = calculateCreditAvailability(company, macro);

    // Request up to 50% of available credit
    const requestAmount = availableCredit * 0.5;

    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.3,
        medium: 0.5,
        hard: 0.7,
    });

    return requestAmount * difficultyMultiplier;
}

/**
 * Decide loan repayment
 */
export function decideLoanRepayment(context: AIDecisionContext): number {
    const { company, difficulty } = context;

    // Repay if cash rich and have debt
    if (company.totalDebt === 0) {
        return 0;
    }

    const cashRatio = calculateCashRatio(company);
    if (cashRatio < 0.3) {
        return 0;
    }

    // Repay 10% of debt per week if cash rich
    const repayment = company.totalDebt * 0.1;

    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.05,
        medium: 0.10,
        hard: 0.15,
    });

    return repayment * difficultyMultiplier;
}
