// Company update logic for simulation

import type { Company, GameState, MacroState, PlayerRecord } from '../types';
import { calculateDailyRevenue, calculateDailyCosts, calculateValuation } from '../formulas';
import { calculatePortfolioValue, processInvestmentOrders } from '../investments';
import { CorporateCalculator } from '../CorporateCalculator';
import { updateCreditLine } from '../loans';
import { LOCATIONS } from '../constants';
import { applyRDInvestment } from '../techTree/techTree';
import { generateAIBudget, decideRDFocus } from '../ai/AIDecisionEngine';
import { WEEKS_PER_YEAR, SHARES_OUTSTANDING, BASE_ANNUAL_SALARY, INFRASTRUCTURE_PER_EMPLOYEE, DAYS_PER_WEEK, QUALITY_DECAY_PER_MONTH, BRAND_DECAY_PER_MONTH } from '../constants/gameConstants';

/**
 * Update a single company for one day
 */
export function updateCompany(
    company: Company,
    macro: MacroState,
    gameDate: Date,
    companies: Map<string, Company>
): void {
    // Calculate revenue and costs
    const dailyRevenue = calculateDailyRevenue(company, macro, gameDate);
    const dailyCosts = calculateDailyCosts(company, macro);

    // Update company financials
    company.dailyRevenue = dailyRevenue;
    company.dailyCosts = dailyCosts;
    company.cash += dailyRevenue - dailyCosts.total;

    // Update trailing annual revenue (simplified: just accumulate)
    company.weeklyRevenue += dailyRevenue;
    company.trailingAnnualRevenue = company.weeklyRevenue * WEEKS_PER_YEAR;

    // Update valuation
    company.valuation = calculateValuation(company, macro);
    company.sharePrice = company.valuation / SHARES_OUTSTANDING;

    // Update profit margin
    company.profitMargin = company.dailyRevenue > 0
        ? (company.dailyRevenue - company.dailyCosts.total) / company.dailyRevenue
        : 0;

    // Update net worth (cash + valuation + portfolio - debt)
    const portfolioValue = calculatePortfolioValue(company.portfolio, macro, companies);
    company.netWorth = company.cash + company.valuation + portfolioValue - company.totalDebt;

    // Update revenue growth rate
    company.revenueGrowthRate = CorporateCalculator.calculateRevenueGrowthRate(company);
}

/**
 * Process weekly updates for all companies (budget allocations take effect)
 */
export function processWeeklyUpdates(
    state: GameState,
    playerRecords?: Map<string, PlayerRecord>
): void {
    for (const company of state.companies.values()) {
        if (company.status !== 'active') continue;

        // Check if this is an AI player and generate budget if needed
        const isAI = playerRecords?.get(company.founderId)?.isAI || false;
        if (isAI && needsAIBudgetUpdate(company)) {
            // Generate AI budget decisions
            const aiBudget = generateAIBudget(company, state, state.config.aiDifficulty);
            company.weeklyBudget = aiBudget;

            // Set R&D focus if not set
            if (!company.techState.rdFocus) {
                company.techState.rdFocus = decideRDFocus(company, state.macro);
            }
        }

        // 1. Process hiring/firing
        processWorkforceChanges(company);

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

        // 5. Process investment orders
        processInvestmentOrders(company, state.macro, state.companies);

        // 6. Update credit line (may change with valuation/monetary standard)
        updateCreditLine(company, state.macro);

        // 7. Process loan requests/repayments
        if (company.weeklyBudget.loanRequest > 0) {
            processLoanRequest(company);
        }
        if (company.weeklyBudget.loanRepayment > 0) {
            processLoanRepayment(company);
        }

        // 8. Decay quality and brand (slowly if no spending)
        decayQualityAndBrand(company);

        // 9. Reset weekly revenue tracking
        company.weeklyRevenue = 0;
    }
}

/**
 * Check if AI company needs budget update (every week)
 */
function needsAIBudgetUpdate(company: Company): boolean {
    return true;
}

/**
 * Apply lobbying effects to regulatory environment
 */
function applyLobbyingEffects(company: Company, lobbyingSpend: number, state: GameState): void {
    // Diminishing returns
    const effectiveness = Math.log10(lobbyingSpend + 1) / 10;

    // Influence regulatory environment for company's industry
    const currentReg = state.macro.regulatoryEnvironment[company.industry];
    const improvement = effectiveness * 0.01;
    state.macro.regulatoryEnvironment[company.industry] = Math.min(1, currentReg + improvement);

    // Track for humanity score
    if (lobbyingSpend > company.dailyRevenue * 7 * 0.1) { // > 10% of weekly revenue
        company.humanityMetrics.excessiveLobbying += effectiveness * 10;
    }
}

/**
 * Process workforce changes (hiring/firing)
 */
function processWorkforceChanges(company: Company): void {
    const plan = company.weeklyBudget.hiringPlan;
    const location = LOCATIONS[company.location];
    const baseSalary = BASE_ANNUAL_SALARY * location.costMultiplier;

    // Hire/fire humans
    if (plan.humans !== 0) {
        const cost = Math.abs(plan.humans) * baseSalary / WEEKS_PER_YEAR;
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
    // AI costs are handled in daily cost calculation
    company.aiEmployees.assistants = Math.max(0, company.aiEmployees.assistants + plan.aiAssistants);
    company.aiEmployees.workers = Math.max(0, company.aiEmployees.workers + plan.aiWorkers);
    company.aiEmployees.managers = Math.max(0, company.aiEmployees.managers + plan.aiManagers);
    company.aiEmployees.executives = Math.max(0, company.aiEmployees.executives + plan.aiExecutives);
}

/**
 * Calculate weekly spending for a category
 */
function calculateWeeklySpending(company: Company, category: 'rd' | 'marketing' | 'lobbying'): number {
    const weeklyDiscretionary = CorporateCalculator.calculateDiscretionaryBudget(company);
    switch (category) {
        case 'rd':
            return weeklyDiscretionary * (company.weeklyBudget.rdPercent / 100);
        case 'marketing':
            return weeklyDiscretionary * (company.weeklyBudget.marketingPercent / 100);
        case 'lobbying':
            return weeklyDiscretionary * (company.weeklyBudget.lobbyingPercent / 100);
    }
}

/**
 * Process loan request
 */
function processLoanRequest(company: Company): void {
    const maxLoan = company.creditLine - company.totalDebt;
    const loanAmount = Math.min(company.weeklyBudget.loanRequest, maxLoan);
    if (loanAmount > 0) {
        company.totalDebt += loanAmount;
        company.cash += loanAmount;
        company.creditUsed += loanAmount;
    }
    company.weeklyBudget.loanRequest = 0;
}

/**
 * Process loan repayment
 */
function processLoanRepayment(company: Company): void {
    const repayment = Math.min(company.weeklyBudget.loanRepayment, company.totalDebt, company.cash);
    if (repayment > 0) {
        company.totalDebt -= repayment;
        company.cash -= repayment;
        company.creditUsed = Math.max(0, company.creditUsed - repayment);
    }
    company.weeklyBudget.loanRepayment = 0;
}

/**
 * Decay quality and brand if no spending
 */
function decayQualityAndBrand(company: Company): void {
    // Quality decays per month if no R&D (convert monthly to weekly)
    if (company.weeklyBudget.rdPercent === 0) {
        company.productQuality = Math.max(0, company.productQuality - QUALITY_DECAY_PER_MONTH / 4);
    }

    // Brand decays per month if no marketing (convert monthly to weekly)
    if (company.weeklyBudget.marketingPercent === 0) {
        company.brandStrength = Math.max(0, company.brandStrength - BRAND_DECAY_PER_MONTH / 4);
    }
}

/**
 * Process yearly updates for all companies
 */
export function processYearlyUpdates(state: GameState): void {
    // Store each company's valuation at the start of the year
    for (const company of state.companies.values()) {
        if (company.status === 'active') {
            company.valuationAtStartOfYear = company.valuation;
        }
    }
}
