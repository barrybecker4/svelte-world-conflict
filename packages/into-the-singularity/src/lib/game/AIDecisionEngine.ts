// AI Decision Engine - Makes decisions for AI players

import type { GameState, Company, WeeklyBudget } from './types';
import { AI_TIERS, getAIMonthlyCost } from './constants';
import { calculateCreditAvailability } from './loans';

export type AIDifficulty = 'easy' | 'medium' | 'hard';

interface AIDecisionContext {
    company: Company;
    macro: GameState['macro'];
    otherCompanies: Company[];
    gameYear: number;
    difficulty: AIDifficulty;
}

/**
 * Generate weekly budget decisions for an AI player
 */
export function generateAIBudget(
    company: Company,
    state: GameState,
    difficulty: AIDifficulty
): WeeklyBudget {
    const context: AIDecisionContext = {
        company,
        macro: state.macro,
        otherCompanies: Array.from(state.companies.values()).filter(c => c.id !== company.id),
        gameYear: state.currentDate.getFullYear(),
        difficulty,
    };

    // Calculate available discretionary budget
    const weeklyRevenue = company.dailyRevenue * 7;
    const weeklyCosts = company.dailyCosts.total * 7;
    const discretionary = weeklyRevenue - weeklyCosts;

    // AI decision making
    const budget: WeeklyBudget = {
        rdPercent: decideRDPercent(context),
        marketingPercent: decideMarketingPercent(context),
        lobbyingPercent: decideLobbyingPercent(context),
        maWarChestPercent: decideMAWarChestPercent(context),
        engineeringPercent: 5, // AI allocates some to engineering
        manufacturingPercent: 5, // AI allocates some to manufacturing
        reservePercent: 10, // AI keeps some in reserve
        hiringPlan: decideHiringPlan(context),
        investmentOrders: decideInvestments(context),
        loanRequest: decideLoanRequest(context),
        loanRepayment: decideLoanRepayment(context),
    };

    // Normalize percentages to sum to 100
    const total = budget.rdPercent + budget.marketingPercent + budget.lobbyingPercent + 
                  budget.maWarChestPercent + budget.engineeringPercent + budget.manufacturingPercent + 
                  budget.reservePercent;
    if (total > 100) {
        const scale = 100 / total;
        budget.rdPercent *= scale;
        budget.marketingPercent *= scale;
        budget.lobbyingPercent *= scale;
        budget.maWarChestPercent *= scale;
        budget.engineeringPercent *= scale;
        budget.manufacturingPercent *= scale;
        budget.reservePercent *= scale;
    }

    return budget;
}

/**
 * Decide R&D percentage based on strategy
 */
function decideRDPercent(context: AIDecisionContext): number {
    const { company, macro, gameYear, difficulty } = context;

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
    const cashRatio = company.cash / company.valuation;
    if (cashRatio > 0.3) {
        baseRD += 10;
    }

    // Decrease R&D if cash poor
    if (cashRatio < 0.1) {
        baseRD -= 15;
    }

    // Difficulty adjustments
    const difficultyMultiplier = {
        easy: 0.8,
        medium: 1.0,
        hard: 1.2,
    }[difficulty];

    return Math.max(0, Math.min(100, baseRD * difficultyMultiplier));
}

/**
 * Decide marketing percentage
 */
function decideMarketingPercent(context: AIDecisionContext): number {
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
    const cashRatio = company.cash / company.valuation;
    if (cashRatio < 0.1) {
        baseMarketing -= 10;
    }

    const difficultyMultiplier = {
        easy: 0.9,
        medium: 1.0,
        hard: 1.1,
    }[difficulty];

    return Math.max(0, Math.min(100, baseMarketing * difficultyMultiplier));
}

/**
 * Decide lobbying percentage
 */
function decideLobbyingPercent(context: AIDecisionContext): number {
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
    const cashRatio = company.cash / company.valuation;
    if (cashRatio < 0.15) {
        baseLobbying = 0;
    }

    const difficultyMultiplier = {
        easy: 0.5,
        medium: 1.0,
        hard: 1.5,
    }[difficulty];

    return Math.max(0, Math.min(100, baseLobbying * difficultyMultiplier));
}

/**
 * Decide M&A war chest percentage
 */
function decideMAWarChestPercent(context: AIDecisionContext): number {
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
    const cashRatio = company.cash / company.valuation;
    if (cashRatio > 0.4) {
        baseMA += 10;
    }

    // Decrease if cash poor
    if (cashRatio < 0.1) {
        baseMA = 0;
    }

    const difficultyMultiplier = {
        easy: 0.7,
        medium: 1.0,
        hard: 1.3,
    }[difficulty];

    return Math.max(0, Math.min(100, baseMA * difficultyMultiplier));
}

/**
 * Decide hiring plan
 */
function decideHiringPlan(context: AIDecisionContext): WeeklyBudget['hiringPlan'] {
    const { company, macro, gameYear, difficulty } = context;

    const plan: WeeklyBudget['hiringPlan'] = {
        humans: 0,
        aiAssistants: 0,
        aiWorkers: 0,
        aiManagers: 0,
        aiExecutives: 0,
    };

    // Calculate if we can afford hiring
    const weeklyRevenue = company.dailyRevenue * 7;
    const weeklyCosts = company.dailyCosts.total * 7;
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
    const difficultyMultiplier = {
        easy: 0.7,
        medium: 1.0,
        hard: 1.3,
    }[difficulty];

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
function decideInvestments(context: AIDecisionContext): WeeklyBudget['investmentOrders'] {
    const { company, macro, difficulty } = context;

    const orders: WeeklyBudget['investmentOrders'] = [];

    // Only invest if cash rich
    const cashRatio = company.cash / company.valuation;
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
    const difficultyMultiplier = {
        easy: 0.5,
        medium: 1.0,
        hard: 1.5,
    }[difficulty];

    for (const order of orders) {
        order.amount *= difficultyMultiplier;
    }

    return orders;
}

/**
 * Decide loan request
 */
function decideLoanRequest(context: AIDecisionContext): number {
    const { company, macro, difficulty } = context;

    // Only take loans if cash poor and profitable
    const cashRatio = company.cash / company.valuation;
    const isProfitable = company.dailyRevenue > company.dailyCosts.total;

    if (cashRatio > 0.2 || !isProfitable) {
        return 0;
    }

    const availableCredit = calculateCreditAvailability(company, macro);

    // Request up to 50% of available credit
    const requestAmount = availableCredit * 0.5;

    const difficultyMultiplier = {
        easy: 0.3,
        medium: 0.5,
        hard: 0.7,
    }[difficulty];

    return requestAmount * difficultyMultiplier;
}

/**
 * Decide loan repayment
 */
function decideLoanRepayment(context: AIDecisionContext): number {
    const { company, difficulty } = context;

    // Repay if cash rich and have debt
    if (company.totalDebt === 0) {
        return 0;
    }

    const cashRatio = company.cash / company.valuation;
    if (cashRatio < 0.3) {
        return 0;
    }

    // Repay 10% of debt per week if cash rich
    const repayment = company.totalDebt * 0.1;

    const difficultyMultiplier = {
        easy: 0.05,
        medium: 0.10,
        hard: 0.15,
    }[difficulty];

    return repayment * difficultyMultiplier;
}

/**
 * Set R&D focus for AI company
 */
export function decideRDFocus(company: Company, macro: GameState['macro']): string | null {
    // Focus on next available milestone in company's industry
    const industryTech = {
        ai_ml: ['advanced_llms', 'ai_workers_viable', 'multimodal_agents', 'proto_agi', 'agi'],
        robotics: ['humanoid_prototype', 'humanoid_1_per_1000', 'humanoid_1_per_100'],
        biotech: ['gene_editing_diseases', 'cancer_cured', 'all_disease_cured', 'aging_halted'],
        energy: ['fusion_net_gain', 'fusion_10_percent', 'fusion_40_percent'],
        finance: ['digital_payments'],
        semiconductors: ['advanced_chips', 'quantum_1000_qubits'],
        consumer_tech: ['mobile_apps'],
        defense: ['defense_contracts'],
    }[company.industry] || [];

    // Find first milestone not yet unlocked
    for (const milestone of industryTech) {
        if (!company.techState.unlockedMilestones.includes(milestone) &&
            !macro.achievedMilestones.includes(milestone)) {
            return milestone;
        }
    }

    // If all industry tech unlocked, focus on general AI/tech
    if (!macro.achievedMilestones.includes('agi')) {
        return 'agi';
    }

    return null;
}

