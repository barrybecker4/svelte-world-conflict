// AI decision heuristics

import type { Company, WeeklyBudget, GameState } from '../types';
import { AI_TIERS, getAIMonthlyCost } from '../constants';
import { calculateCreditAvailability } from '../loans';
import { DAYS_PER_WEEK } from '../constants/gameConstants';

export type AIDifficulty = 'easy' | 'medium' | 'hard';

export interface AIDecisionContext {
    company: Company;
    macro: GameState['macro'];
    otherCompanies: Company[];
    gameYear: number;
    difficulty: AIDifficulty;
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
    difficulty: AIDifficulty,
    multipliers: Record<AIDifficulty, number>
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
 * Decide M&A war chest percentage
 */
export function decideMAWarChestPercent(context: AIDecisionContext): number {
    const { company, otherCompanies, difficulty } = context;

    let baseMA = 10;

    // Increase if there are weak competitors
    const weakCompetitors = otherCompanies.filter(c =>
        c.status === 'active' &&
        c.valuation < company.valuation * 0.5 &&
        c.cash < company.cash * 0.3
    ).length;

    if (weakCompetitors > 0) {
        baseMA += 15;
    }

    // Increase if cash rich
    const cashRatio = calculateCashRatio(company);
    if (cashRatio > 0.4) {
        baseMA += 10;
    }

    // Decrease if cash poor
    if (cashRatio < 0.1) {
        baseMA = 0;
    }

    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.7,
        medium: 1.0,
        hard: 1.3,
    });

    return Math.max(0, Math.min(100, baseMA * difficultyMultiplier));
}

/**
 * Decide hiring plan
 */
export function decideHiringPlan(context: AIDecisionContext): WeeklyBudget['hiringPlan'] {
    const { company, macro, gameYear, difficulty } = context;

    const plan: WeeklyBudget['hiringPlan'] = {
        humans: 0,
        aiAssistants: 0,
        aiWorkers: 0,
        aiManagers: 0,
        aiExecutives: 0,
    };

    // Calculate if we can afford hiring
    const weeklyRevenue = company.dailyRevenue * DAYS_PER_WEEK;
    const weeklyCosts = company.dailyCosts.total * DAYS_PER_WEEK;
    const availableCash = company.cash;

    // Only hire if profitable or cash rich
    if (weeklyRevenue < weeklyCosts && availableCash < company.valuation * 0.1) {
        // Fire humans if unprofitable
        if (company.humanEmployees > 10) {
            plan.humans = -Math.floor(company.humanEmployees * 0.05); // Fire 5%
        }
        return plan;
    }

    // Hire AI based on availability and cost
    if (gameYear >= AI_TIERS.assistant.availableFrom) {
        const assistantCost = getAIMonthlyCost('assistant', gameYear) / 4; // Weekly
        if (availableCash > assistantCost * 10) {
            plan.aiAssistants = Math.floor(availableCash / assistantCost / 10);
        }
    }

    if (gameYear >= AI_TIERS.worker.availableFrom) {
        const workerCost = getAIMonthlyCost('worker', gameYear) / 4;
        if (availableCash > workerCost * 10 && company.aiEmployees.assistants > 50) {
            plan.aiWorkers = Math.floor(availableCash / workerCost / 20);
        }
    }

    if (gameYear >= AI_TIERS.manager.availableFrom) {
        const managerCost = getAIMonthlyCost('manager', gameYear) / 4;
        if (availableCash > managerCost * 10 && company.aiEmployees.workers > 20) {
            plan.aiManagers = Math.floor(availableCash / managerCost / 30);
        }
    }

    if (gameYear >= AI_TIERS.executive.availableFrom) {
        const executiveCost = getAIMonthlyCost('executive', gameYear) / 4;
        if (availableCash > executiveCost * 10 && company.aiEmployees.managers > 5) {
            plan.aiExecutives = Math.floor(availableCash / executiveCost / 50);
        }
    }

    // Hire humans if growing and AI not available
    if (weeklyRevenue > weeklyCosts * 1.2 && company.humanEmployees < 1000) {
        const canAfford = Math.floor(availableCash / 2000); // Rough weekly salary
        plan.humans = Math.min(10, canAfford);
    }

    // Difficulty adjustments
    const difficultyMultiplier = getDifficultyMultiplier(difficulty, {
        easy: 0.7,
        medium: 1.0,
        hard: 1.3,
    });

    plan.humans = Math.floor(plan.humans * difficultyMultiplier);
    plan.aiAssistants = Math.floor(plan.aiAssistants * difficultyMultiplier);
    plan.aiWorkers = Math.floor(plan.aiWorkers * difficultyMultiplier);
    plan.aiManagers = Math.floor(plan.aiManagers * difficultyMultiplier);
    plan.aiExecutives = Math.floor(plan.aiExecutives * difficultyMultiplier);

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

    // Invest in stocks if market sentiment is positive
    if (macro.marketSentiment > 20) {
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
