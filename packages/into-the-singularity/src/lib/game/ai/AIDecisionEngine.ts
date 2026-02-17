// AI Decision Engine - Makes decisions for AI players

import type { GameState, Company, WeeklyBudget } from '../types';
import {
    type AIDecisionContext,
    type AIDifficulty,
    decideRDPercent,
    decideMarketingPercent,
    decideLobbyingPercent,
    decideHiringPlan,
    decideInvestments,
    decideLoanRequest,
    decideLoanRepayment,
} from './AiDecisionHeuristics';

export type { AIDifficulty } from './AiDecisionHeuristics';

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

    // AI decision making: set five buckets first, reserve = leftover
    const budget: WeeklyBudget = {
        rdPercent: decideRDPercent(context),
        marketingPercent: decideMarketingPercent(context),
        lobbyingPercent: decideLobbyingPercent(context),
        engineeringPercent: 5,
        manufacturingPercent: 5,
        reservePercent: 0,
        aiPayrollPercent: 0,
        hiringPlan: decideHiringPlan(context),
        investmentOrders: decideInvestments(context),
        loanRequest: decideLoanRequest(context),
        loanRepayment: decideLoanRepayment(context),
    };

    let sumFive =
        budget.rdPercent +
        budget.marketingPercent +
        budget.lobbyingPercent +
        budget.engineeringPercent +
        budget.manufacturingPercent;
    if (sumFive > 100) {
        const scale = 100 / sumFive;
        budget.rdPercent *= scale;
        budget.marketingPercent *= scale;
        budget.lobbyingPercent *= scale;
        budget.engineeringPercent *= scale;
        budget.manufacturingPercent *= scale;
        sumFive = 100;
    }
    budget.reservePercent = Math.max(0, 100 - sumFive);

    return budget;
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
