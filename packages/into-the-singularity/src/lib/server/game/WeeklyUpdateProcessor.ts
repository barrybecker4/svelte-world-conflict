/**
 * Handles weekly updates (budget allocations, workforce, loans, investments)
 */

import type { GameState, Company } from '$lib/game/types';
import { CorporateCalculator } from '$lib/game/CorporateCalculator';
import { applyRDInvestment } from '$lib/game/techTree/techTree';
import { processInvestmentOrders } from '$lib/game/investments';
import { updateCreditLine } from '$lib/game/loans';
import { LOCATIONS } from '$lib/game/constants';
import { BASE_ANNUAL_SALARY } from '$lib/game/constants/gameConstants';

/**
 * Process weekly updates for all active companies
 */
export function processWeeklyUpdates(state: GameState): void {
    for (const company of state.companies.values()) {
        if (company.status !== 'active') continue;

        // 1. Process hiring/firing
        processWorkforceChanges(company, state);

        // 2. Apply R&D spending
        const weeklyRD = calculateWeeklySpending(company, 'rd');
        if (weeklyRD > 0) {
            CorporateCalculator.updateProductQuality(company, weeklyRD);
            // Apply R&D to tech tree if target is set
            if (company.techState.rdFocus) {
                applyRDInvestment(company, weeklyRD, company.techState.rdFocus, state.macro);
            }
        }

        // 3. Apply marketing spending
        const weeklyMarketing = calculateWeeklySpending(company, 'marketing');
        if (weeklyMarketing > 0) {
            CorporateCalculator.updateBrandStrength(company, weeklyMarketing);
        }

        // 4. Apply lobbying spending
        const weeklyLobbying = calculateWeeklySpending(company, 'lobbying');
        if (weeklyLobbying > 0) {
            applyLobbyingEffects(company, weeklyLobbying, state);
        }

        // 5. Apply engineering spending
        const weeklyEngineering = calculateWeeklySpending(company, 'engineering');
        if (weeklyEngineering > 0) {
            applyEngineeringEffects(company, weeklyEngineering);
        }

        // 6. Apply manufacturing spending
        const weeklyManufacturing = calculateWeeklySpending(company, 'manufacturing');
        if (weeklyManufacturing > 0) {
            applyManufacturingEffects(company, weeklyManufacturing);
        }

        // 7. Process investment orders
        if (company.weeklyBudget.investmentOrders.length > 0) {
            processInvestmentOrders(company, company.weeklyBudget.investmentOrders, state.macro);
            company.weeklyBudget.investmentOrders = []; // Clear processed orders
        }

        // 8. Process loans
        processLoans(company);

        // 9. Update credit line
        updateCreditLine(company, state.macro);

        // 10. Reset weekly revenue counter
        company.weeklyRevenue = 0;
    }
}

/**
 * Process workforce changes (hiring/firing)
 */
function processWorkforceChanges(company: Company, state: GameState): void {
    const plan = company.weeklyBudget.hiringPlan;
    const location = LOCATIONS[company.location];
    const baseSalary = BASE_ANNUAL_SALARY * location.costMultiplier;

    // Hire/fire humans
    if (plan.humans !== 0) {
        const cost = Math.abs(plan.humans) * baseSalary / 52; // Weekly cost
        if (plan.humans > 0 && company.cash >= cost) {
            company.humanEmployees += plan.humans;
            company.humanWorkforce.count = company.humanEmployees;
            company.cash -= cost;
            company.humanityMetrics.jobsCreatedNet += plan.humans;
        } else if (plan.humans < 0) {
            company.humanEmployees = Math.max(0, company.humanEmployees + plan.humans);
            company.humanWorkforce.count = company.humanEmployees;
            company.humanityMetrics.jobsCreatedNet += plan.humans; // Negative
            if (Math.abs(plan.humans) > 10) {
                company.humanityMetrics.massLayoffs += Math.abs(plan.humans);
            }
        }
    }

    // Hire AI (simplified - just add to counts)
    company.aiEmployees.assistants = Math.max(0, company.aiEmployees.assistants + plan.aiAssistants);
    company.aiEmployees.workers = Math.max(0, company.aiEmployees.workers + plan.aiWorkers);
    company.aiEmployees.managers = Math.max(0, company.aiEmployees.managers + plan.aiManagers);
    company.aiEmployees.executives = Math.max(0, company.aiEmployees.executives + plan.aiExecutives);
}

/**
 * Calculate weekly spending for a category
 */
function calculateWeeklySpending(company: Company, category: 'rd' | 'marketing' | 'lobbying' | 'engineering' | 'manufacturing'): number {
    const discretionary = company.weeklyBudgetRemaining !== undefined 
        ? company.weeklyBudgetRemaining 
        : CorporateCalculator.calculateDiscretionaryBudget(company);
    const percent = category === 'rd' ? company.weeklyBudget.rdPercent :
                   category === 'marketing' ? company.weeklyBudget.marketingPercent :
                   category === 'lobbying' ? company.weeklyBudget.lobbyingPercent :
                   category === 'engineering' ? company.weeklyBudget.engineeringPercent :
                   company.weeklyBudget.manufacturingPercent;
    return discretionary * (percent / 100);
}

/**
 * Apply lobbying effects
 */
function applyLobbyingEffects(company: Company, lobbyingSpend: number, state: GameState): void {
    // Diminishing returns
    const effectiveness = Math.log10(lobbyingSpend + 1) / 10;

    // Influence regulatory environment
    const currentReg = state.macro.regulatoryEnvironment[company.industry];
    const improvement = effectiveness * 0.01;
    state.macro.regulatoryEnvironment[company.industry] = Math.min(1, currentReg + improvement);

    // Track for humanity score
    if (lobbyingSpend > company.weeklyRevenue * 0.1) {
        company.humanityMetrics.excessiveLobbying += effectiveness * 10;
    }
}

/**
 * Apply engineering spending effects
 */
function applyEngineeringEffects(company: Company, engineeringSpend: number): void {
    // Engineering improves product quality (similar to R&D but more focused)
    // $1M = 0.8 points (slightly less efficient than R&D)
    const qualityIncrease = (engineeringSpend / 1_000_000) * 0.8;
    company.productQuality = Math.min(100, company.productQuality + qualityIncrease);
}

/**
 * Apply manufacturing spending effects
 */
function applyManufacturingEffects(company: Company, manufacturingSpend: number): void {
    // Manufacturing improves production efficiency and can reduce costs
    // Also contributes to product quality through better production processes
    const qualityIncrease = (manufacturingSpend / 1_000_000) * 0.5;
    company.productQuality = Math.min(100, company.productQuality + qualityIncrease);
    
    // Manufacturing can also improve brand strength through quality reputation
    const brandIncrease = (manufacturingSpend / 1_000_000) * 0.3;
    company.brandStrength = Math.min(100, company.brandStrength + brandIncrease);
}

/**
 * Process loans (requests and repayments)
 */
function processLoans(company: Company): void {
    // Process loan requests
    if (company.weeklyBudget.loanRequest > 0) {
        const availableCredit = company.creditLine - company.creditUsed;
        const loanAmount = Math.min(company.weeklyBudget.loanRequest, availableCredit);
        if (loanAmount > 0) {
            company.cash += loanAmount;
            company.creditUsed += loanAmount;
            company.totalDebt += loanAmount;
        }
        company.weeklyBudget.loanRequest = 0;
    }

    // Process loan repayments
    if (company.weeklyBudget.loanRepayment > 0) {
        const repayment = Math.min(company.weeklyBudget.loanRepayment, company.totalDebt, company.cash);
        company.cash -= repayment;
        company.totalDebt -= repayment;
        company.creditUsed = Math.max(0, company.creditUsed - repayment);
        company.weeklyBudget.loanRepayment = 0;
    }
}
