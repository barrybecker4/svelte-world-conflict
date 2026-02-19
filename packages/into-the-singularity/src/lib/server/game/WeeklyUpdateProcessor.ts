/**
 * Handles weekly updates (budget allocations, workforce, loans, investments)
 */

import type { GameState, Company } from '$lib/game/types';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import { processWorkforceChanges } from './WorkforceProcessor';
import { applyRDInvestment } from '$lib/game/techTree/techTree';
import { applyRDToPatents } from '$lib/game/patents/patents';
import { processInvestmentOrders } from '$lib/game/market/investments';
import { updateCreditLine } from '$lib/game/market/loans';
import {
    RD_BASE_COST_PER_PATENT,
    BRAND_DECAY_PER_MONTH,
    BRAND_DECAY_EXTRA_WHEN_ZERO_PER_MONTH,
    QUALITY_DECAY_PER_MONTH,
    QUALITY_DECAY_MULTIPLIER_WHEN_LOW_ENG_MFG,
    WEEKS_PER_MONTH
} from '$lib/game/constants/gameConstants';
import { cleanupExpiredProposals, pruneOldProposals } from '$lib/game/proposals/proposals';
import {
    INDUSTRY_BUDGET_PREFERENCES,
    getMarketingOutlierBelow,
    getEngMfgOutlierBelow
} from '$lib/game/constants/industryBudgetPreferences';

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
        const brandDecay = getWeeklyBrandDecay(company);
        if (brandDecay > 0) {
            company.brandStrength = Math.max(0, company.brandStrength - brandDecay);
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
        const qualityDecay = getWeeklyQualityDecay(company);
        if (qualityDecay > 0) {
            company.productQuality = Math.max(0, company.productQuality - qualityDecay);
        }

        // 7. Process investment orders
        if (company.weeklyBudget.investmentOrders.length > 0) {
            processInvestmentOrders(company, state.macro, state.companies);
            company.weeklyBudget.investmentOrders = []; // Clear processed orders
        }

        // 8. Process loans
        processLoans(company);

        // 9. Update credit line
        updateCreditLine(company, state.macro);

        // 10. Reset weekly revenue counter
        company.weeklyRevenue = 0;
    }

    // 11. Redistribute market share by industry (quality, brand, growth, floor 0.01%, cap)
    CorporateCalculator.redistributeMarketShareByIndustry(state.companies, state.macro);

    // 12. Prune proposals to prevent unbounded memory growth in long games
    cleanupExpiredProposals(state);
    pruneOldProposals(state);
}

export function getWeeklyBrandDecay(company: Company): number {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[company.industry];
    if (company.weeklyBudget.marketingPercent >= getMarketingOutlierBelow(prefs)) return 0;
    let base = BRAND_DECAY_PER_MONTH / WEEKS_PER_MONTH;
    if (company.weeklyBudget.marketingPercent === 0) {
        base += BRAND_DECAY_EXTRA_WHEN_ZERO_PER_MONTH / WEEKS_PER_MONTH;
    }
    const qualityDecayMultiplier = 1 + (1 - company.productQuality / 100) * 0.5;
    return base * qualityDecayMultiplier;
}

export function getWeeklyQualityDecay(company: Company): number {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[company.industry];
    const engMfgSum = company.weeklyBudget.engineeringPercent + company.weeklyBudget.manufacturingPercent;
    if (engMfgSum >= getEngMfgOutlierBelow(prefs)) return 0;
    const base = QUALITY_DECAY_PER_MONTH / WEEKS_PER_MONTH;
    return base * QUALITY_DECAY_MULTIPLIER_WHEN_LOW_ENG_MFG;
}

/**
 * Calculate weekly spending for a category
 */
function calculateWeeklySpending(
    company: Company,
    category: 'rd' | 'marketing' | 'lobbying' | 'engineering' | 'manufacturing'
): number {
    const discretionary =
        company.weeklyBudgetRemaining !== undefined
            ? company.weeklyBudgetRemaining
            : CorporateCalculator.calculateDiscretionaryBudget(company);
    const percent =
        category === 'rd'
            ? company.weeklyBudget.rdPercent
            : category === 'marketing'
              ? company.weeklyBudget.marketingPercent
              : category === 'lobbying'
                ? company.weeklyBudget.lobbyingPercent
                : category === 'engineering'
                  ? company.weeklyBudget.engineeringPercent
                  : company.weeklyBudget.manufacturingPercent;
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
