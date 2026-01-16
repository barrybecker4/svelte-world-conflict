// Company update logic for simulation

import type { Company, GameState, MacroState, PlayerRecord, BankruptcyCause } from '../types';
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

    // If company is bankrupt, don't update anything - bankruptcy is permanent
    if (company.status === 'bankrupt') {
        return;
    }

    // Update trailing annual revenue (simplified: just accumulate)
    company.weeklyRevenue += dailyRevenue;
    // Smooth annualized revenue so it doesn't jump/reset to 0 with weeklyRevenue.
    // CRITICAL: Never let trailingAnnualRevenue decay below a safe minimum to prevent valuation drops to 0.
    const annualized = dailyRevenue * 365;
    const previousTrailing = company.trailingAnnualRevenue;
    if (previousTrailing > 0) {
        const alphaRevenue = 0.08; // Increased from 0.02 for faster updates
        const newTrailing = previousTrailing * (1 - alphaRevenue) + annualized * alphaRevenue;
        // Prevent decay: if new value is lower than previous, keep at least 50% of previous
        // This prevents temporary revenue dips from causing valuation collapse
        company.trailingAnnualRevenue = Math.max(newTrailing, previousTrailing * 0.5);
    } else {
        company.trailingAnnualRevenue = Math.max(annualized, 1000); // Minimum $1k annual revenue floor
    }

    // Update valuation
    const rawValuation = calculateValuation(company, macro);
    const prev = company.valuation;
    
    // CRITICAL: If valuation hits 0 or below, declare bankruptcy immediately
    // Bankruptcy is permanent - company cannot recover
    if (rawValuation <= 0 || prev <= 0) {
        company.status = 'bankrupt';
        company.valuation = 0;
        company.sharePrice = 0;
        
        // Determine and record the cause of bankruptcy (simplified for simulation)
        company.bankruptcyCause = determineBankruptcyCauseSimulation(company, macro, prev, rawValuation, dailyRevenue, dailyCosts);
        
        return; // Stop all updates for bankrupt companies
    }
    
    // Damp daily valuation swings to avoid extreme share price volatility.
    // Allow moderate volatility (±15% max) with less smoothing for more realistic movement.
    // ALWAYS enforce minimum floor to prevent drops to 0
    const minValuation = prev * 0.10; // 10% of previous valuation floor
    const safeRawValuation = Math.max(minValuation, rawValuation);
    
    const MAX_DAILY_CHANGE = 0.15; // ±15% per (sim) day (increased from 10%)
    const min = prev * (1 - MAX_DAILY_CHANGE);
    const max = prev * (1 + MAX_DAILY_CHANGE);
    const capped = Math.max(min, Math.min(max, safeRawValuation));
    const alpha = 0.45; // Less smoothing (increased from 0.25) = more volatility
    company.valuation = prev * (1 - alpha) + capped * alpha;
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

/**
 * Determine the cause of bankruptcy for simulation (simplified version without full game state)
 */
function determineBankruptcyCauseSimulation(
    company: Company,
    macro: MacroState,
    previousValuation: number,
    rawValuation: number,
    dailyRevenue: number,
    dailyCosts: any
): BankruptcyCause {
    // Check if costs significantly exceed revenue (likely due to budget decisions)
    const costRevenueRatio = dailyCosts.total / (dailyRevenue || 1);
    if (costRevenueRatio > 1.5) {
        // High costs relative to revenue - likely due to player's budget allocation
        const highCostCategories: string[] = [];
        if (dailyCosts.payroll > dailyRevenue * 0.5) highCostCategories.push('excessive payroll');
        if (dailyCosts.aiServices > dailyRevenue * 0.3) highCostCategories.push('high AI service costs');
        if (dailyCosts.debtService > dailyRevenue * 0.2) highCostCategories.push('heavy debt burden');
        if (dailyCosts.rdSpend + dailyCosts.marketingSpend + dailyCosts.lobbyingSpend > dailyRevenue * 0.4) {
            highCostCategories.push('high discretionary spending');
        }

        if (highCostCategories.length > 0) {
            return {
                type: 'player_action',
                description: `Your company went bankrupt due to unsustainable costs. Your budget allocations led to ${highCostCategories.join(', ')} that exceeded your revenue.`,
                details: {
                    actionType: 'budget_allocation'
                }
            };
        }
    }

    // Check if revenue dropped significantly
    if (dailyRevenue < company.trailingAnnualRevenue / 365 * 0.3) {
        // Revenue dropped by more than 70% - could be market forces or poor decisions
        if (company.productQuality < 30 || company.brandStrength < 30) {
            return {
                type: 'player_action',
                description: `Your company went bankrupt due to declining revenue. Your low product quality (${company.productQuality.toFixed(1)}) and brand strength (${company.brandStrength.toFixed(1)}) caused customers to abandon your products.`,
                details: {
                    actionType: 'insufficient_investment'
                }
            };
        }
    }

    // Check for macro conditions that might have contributed
    if (macro.marketSentiment < -0.5 || macro.gdpGrowthRate < -0.1) {
        return {
            type: 'macro_event',
            description: `Your company went bankrupt due to poor macroeconomic conditions. Market sentiment was very negative (${(macro.marketSentiment * 100).toFixed(1)}%) and GDP growth was ${(macro.gdpGrowthRate * 100).toFixed(1)}%, creating a challenging business environment.`,
            details: {
                eventType: 'economic_downturn'
            }
        };
    }

    // Default: market forces
    return {
        type: 'market_forces',
        description: `Your company went bankrupt due to market forces. Revenue declined while costs remained high, leading to an unsustainable financial position. This could be due to increased competition, changing market conditions, or natural business cycles.`
    };
}
