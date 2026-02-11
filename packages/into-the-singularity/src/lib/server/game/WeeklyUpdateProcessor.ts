/**
 * Handles weekly updates (budget allocations, workforce, loans, investments)
 */

import type { GameState, Company } from '$lib/game/types';
import { CorporateCalculator } from '$lib/game/CorporateCalculator';
import { applyRDInvestment } from '$lib/game/techTree/techTree';
import { applyRDToPatents } from '$lib/game/patents/patents';
import { processInvestmentOrders } from '$lib/game/investments';
import { updateCreditLine } from '$lib/game/loans';
import { LOCATIONS, getAIMonthlyCost } from '$lib/game/constants';
import { BASE_ANNUAL_SALARY, DAYS_PER_WEEK, WEEKS_PER_YEAR, RD_BASE_COST_PER_PATENT } from '$lib/game/constants/gameConstants';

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
            applyRDToPatents(company, weeklyRD, RD_BASE_COST_PER_PATENT);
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
 * Process workforce changes (automatic based on AI payroll percentage)
 */
function processWorkforceChanges(company: Company, state: GameState): void {
    const location = LOCATIONS[company.location];
    const baseSalary = BASE_ANNUAL_SALARY * location.costMultiplier;
    const gameYear = new Date().getFullYear() + state.macro.yearsElapsed;
    
    // Get AI payroll percentage (default to 0 if not set for backward compatibility)
    const aiPayrollPercent = company.weeklyBudget.aiPayrollPercent ?? 0;
    
    // Calculate total payroll budget from categories that use workforce
    // Engineering and Manufacturing allocations represent payroll spending
    const payrollCategories = company.weeklyBudget.engineeringPercent + company.weeklyBudget.manufacturingPercent;
    const discretionary = company.weeklyBudgetRemaining !== undefined 
        ? company.weeklyBudgetRemaining 
        : CorporateCalculator.calculateDiscretionaryBudget(company);
    const totalPayrollBudget = discretionary * (payrollCategories / 100);
    
    // Split payroll based on AI percentage
    const humanPayrollBudget = totalPayrollBudget * (1 - aiPayrollPercent / 100);
    const aiPayrollBudget = totalPayrollBudget * (aiPayrollPercent / 100);
    
    // Calculate target headcounts
    const weeklySalary = baseSalary / WEEKS_PER_YEAR;
    const targetHumanCount = humanPayrollBudget > 0 ? Math.floor(humanPayrollBudget / weeklySalary) : 0;
    
    // For AI, calculate based on effective cost per human-equivalent
    const productivityMultiplier = CorporateCalculator.calculateAIProductivityMultiplier(company, state.macro);
    const effectiveAICost = CorporateCalculator.calculateEffectiveAICostPerHumanEquivalent(company, state.macro);
    const weeklyAICost = effectiveAICost * 30 / DAYS_PER_WEEK; // Monthly to weekly
    const targetAIHumanEquivalent = aiPayrollBudget > 0 ? Math.floor(aiPayrollBudget / weeklyAICost) : 0;
    
    // Distribute AI across tiers based on availability and cost-effectiveness
    // Priority: workers (most cost-effective), then assistants, then managers, then executives
    const targetAICounts = distributeAITiers(targetAIHumanEquivalent, gameYear, company.cash);
    
    // Calculate changes needed
    const humanChange = targetHumanCount - company.humanEmployees;
    const aiWorkerChange = targetAICounts.workers - company.aiEmployees.workers;
    const aiAssistantChange = targetAICounts.assistants - company.aiEmployees.assistants;
    const aiManagerChange = targetAICounts.managers - company.aiEmployees.managers;
    const aiExecutiveChange = targetAICounts.executives - company.aiEmployees.executives;
    
    // Apply changes gradually (max 20% change per week to avoid sudden shifts)
    const maxWeeklyChange = Math.max(1, Math.floor(company.humanEmployees * 0.2));
    const actualHumanChange = Math.max(-maxWeeklyChange, Math.min(maxWeeklyChange, humanChange));
    
    // Update human employees
    if (actualHumanChange !== 0) {
        const cost = Math.abs(actualHumanChange) * weeklySalary;
        if (actualHumanChange > 0 && company.cash >= cost) {
            company.humanEmployees += actualHumanChange;
            company.humanWorkforce.count = company.humanEmployees;
            company.cash -= cost;
            company.humanityMetrics.jobsCreatedNet += actualHumanChange;
        } else if (actualHumanChange < 0) {
            company.humanEmployees = Math.max(0, company.humanEmployees + actualHumanChange);
            company.humanWorkforce.count = company.humanEmployees;
            company.humanityMetrics.jobsCreatedNet += actualHumanChange; // Negative
            if (Math.abs(actualHumanChange) > 10) {
                company.humanityMetrics.massLayoffs += Math.abs(actualHumanChange);
            }
        }
    }
    
    // Update AI employees (apply changes gradually)
    const maxAIChange = Math.max(1, Math.floor((company.aiEmployees.workers + company.aiEmployees.assistants) * 0.2));
    const actualAIWorkerChange = Math.max(-maxAIChange, Math.min(maxAIChange, aiWorkerChange));
    const actualAIAssistantChange = Math.max(-maxAIChange, Math.min(maxAIChange, aiAssistantChange));
    const actualAIManagerChange = Math.max(-maxAIChange, Math.min(maxAIChange, aiManagerChange));
    const actualAIExecutiveChange = Math.max(-maxAIChange, Math.min(maxAIChange, aiExecutiveChange));
    
    // Calculate AI costs
    const aiWorkerCost = actualAIWorkerChange > 0 ? actualAIWorkerChange * getAIMonthlyCost('worker', gameYear) / 4 : 0;
    const aiAssistantCost = actualAIAssistantChange > 0 ? actualAIAssistantChange * getAIMonthlyCost('assistant', gameYear) / 4 : 0;
    const aiManagerCost = actualAIManagerChange > 0 ? actualAIManagerChange * getAIMonthlyCost('manager', gameYear) / 4 : 0;
    const aiExecutiveCost = actualAIExecutiveChange > 0 ? actualAIExecutiveChange * getAIMonthlyCost('executive', gameYear) / 4 : 0;
    const totalAICost = aiWorkerCost + aiAssistantCost + aiManagerCost + aiExecutiveCost;
    
    // Apply AI changes if affordable
    if (totalAICost <= company.cash || totalAICost === 0) {
        company.aiEmployees.workers = Math.max(0, company.aiEmployees.workers + actualAIWorkerChange);
        company.aiEmployees.assistants = Math.max(0, company.aiEmployees.assistants + actualAIAssistantChange);
        company.aiEmployees.managers = Math.max(0, company.aiEmployees.managers + actualAIManagerChange);
        company.aiEmployees.executives = Math.max(0, company.aiEmployees.executives + actualAIExecutiveChange);
        if (totalAICost > 0) {
            company.cash -= totalAICost;
        }
    }
}

/**
 * Distribute AI human-equivalents across tiers based on availability and cost-effectiveness
 */
function distributeAITiers(totalHumanEquivalent: number, gameYear: number, availableCash: number): {
    assistants: number;
    workers: number;
    managers: number;
    executives: number;
} {
    const result = {
        assistants: 0,
        workers: 0,
        managers: 0,
        executives: 0
    };
    
    if (totalHumanEquivalent <= 0) return result;
    
    // Priority order: workers (most cost-effective), assistants, managers, executives
    // Workers are 1.0x human equivalent and most cost-effective
    // Assistants are 0.5x (augment, don't replace)
    // Managers are 3.0x
    // Executives are 10.0x
    
    let remaining = totalHumanEquivalent;
    
    // First, try to fill with workers (available from 2027)
    if (gameYear >= 2027 && remaining > 0) {
        const workerCost = getAIMonthlyCost('worker', gameYear);
        const weeklyWorkerCost = workerCost / 4;
        const maxWorkersAffordable = Math.floor(availableCash / weeklyWorkerCost);
        const maxWorkersByBudget = Math.floor(remaining / 1.0); // 1 worker = 1 human equivalent
        
        result.workers = Math.min(maxWorkersAffordable, maxWorkersByBudget);
        remaining -= result.workers * 1.0;
        availableCash -= result.workers * weeklyWorkerCost;
    }
    
    // Then assistants (available from 2024, but less efficient)
    if (gameYear >= 2024 && remaining > 0) {
        const assistantCost = getAIMonthlyCost('assistant', gameYear);
        const weeklyAssistantCost = assistantCost / 4;
        const maxAssistantsAffordable = Math.floor(availableCash / weeklyAssistantCost);
        const maxAssistantsByBudget = Math.floor(remaining / 0.5); // 1 assistant = 0.5 human equivalent
        
        result.assistants = Math.min(maxAssistantsAffordable, maxAssistantsByBudget);
        remaining -= result.assistants * 0.5;
        availableCash -= result.assistants * weeklyAssistantCost;
    }
    
    // Then managers (available from 2035)
    if (gameYear >= 2035 && remaining > 0) {
        const managerCost = getAIMonthlyCost('manager', gameYear);
        const weeklyManagerCost = managerCost / 4;
        const maxManagersAffordable = Math.floor(availableCash / weeklyManagerCost);
        const maxManagersByBudget = Math.floor(remaining / 3.0); // 1 manager = 3 human equivalents
        
        result.managers = Math.min(maxManagersAffordable, maxManagersByBudget);
        remaining -= result.managers * 3.0;
        availableCash -= result.managers * weeklyManagerCost;
    }
    
    // Finally executives (available from 2037)
    if (gameYear >= 2037 && remaining > 0) {
        const executiveCost = getAIMonthlyCost('executive', gameYear);
        const weeklyExecutiveCost = executiveCost / 4;
        const maxExecutivesAffordable = Math.floor(availableCash / weeklyExecutiveCost);
        const maxExecutivesByBudget = Math.floor(remaining / 10.0); // 1 executive = 10 human equivalents
        
        result.executives = Math.min(maxExecutivesAffordable, maxExecutivesByBudget);
    }
    
    return result;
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
