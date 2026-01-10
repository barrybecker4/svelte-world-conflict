// AI Decision Engine - Makes decisions for AI players

import type { GameState, Company, WeeklyBudget } from './types';
import {
    type AIDecisionContext,
    decideRDPercent,
    decideMarketingPercent,
    decideLobbyingPercent,
    decideMAWarChestPercent,
    decideHiringPlan,
    decideInvestments,
    decideLoanRequest,
    decideLoanRepayment,
} from './ai/AiDecisionHeuristics';

export type { AIDifficulty } from './ai/AiDecisionHeuristics';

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
