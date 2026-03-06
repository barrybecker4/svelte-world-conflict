/**
 * Handles weekly updates (budget allocations, workforce, loans, investments)
 */

import type { GameState, Company } from '$lib/game/types';
import { v4 as uuidv4 } from 'uuid';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import { processWorkforceChanges, computeAndSetHumanLaborScarcity } from './WorkforceProcessor';
import { applyRDInvestment } from '$lib/game/techTree/techTree';
import { applyRDToPatents } from '$lib/game/patents/patents';
import { appendEvent } from '$lib/game/utils/eventLogUtils';
import { processInvestmentOrders, calculatePortfolioValue } from '$lib/game/market/investments';
import { updateCreditLine } from '$lib/game/market/loans';
import {
    MIN_SHARES_OUTSTANDING,
    RD_BASE_COST_PER_PATENT,
    BRAND_DECAY_PER_MONTH,
    BRAND_DECAY_EXTRA_WHEN_ZERO_PER_MONTH,
    QUALITY_DECAY_PER_MONTH,
    QUALITY_DECAY_MULTIPLIER_WHEN_LOW_ENG_MFG,
    QUALITY_RECOVERY_BONUS_PER_WEEK,
    QUALITY_RECOVERY_THRESHOLD,
    BRAND_RECOVERY_BONUS_PER_WEEK,
    BRAND_RECOVERY_THRESHOLD,
    WEEKS_PER_MONTH
} from '$lib/game/constants/gameConstants';
import { cleanupExpiredProposals, pruneOldProposals } from '$lib/game/proposals/proposals';
import {
    INDUSTRY_BUDGET_PREFERENCES,
    getMarketingOutlierBelow,
    getEngMfgOutlierBelow,
    getSpendingEffectivenessMultiplier,
    getMinAdvisable,
    getEngineeringAdequatePercent,
    getManufacturingAdequatePercent,
    getMaxAchievableQuality,
    getMaxAchievableBrand
} from '$lib/game/constants/industryBudgetPreferences';
import { generateAIBudget, decideRDFocus } from '$lib/game/ai/AIDecisionEngine';
import { getPurchasingPowerMultiplier } from '$lib/game/company/purchasingPower';

/**
 * Process weekly updates for all active companies
 */
export function processWeeklyUpdates(state: GameState): void {
    for (const company of state.companies.values()) {
        if (company.status !== 'active') continue;

        if (company.isAI) {
            const difficulty = company.aiDifficulty ?? state.config.aiDifficulty ?? 'medium';
            company.weeklyBudget = generateAIBudget(company, state, difficulty);
            const rdFocus = decideRDFocus(company, state.macro);
            company.techState.rdFocus = rdFocus;
        }
    }

    computeAndSetHumanLaborScarcity(state);

    for (const company of state.companies.values()) {
        if (company.status !== 'active') continue;

        // 1. Process hiring/firing
        processWorkforceChanges(company, state);

        // 2. Apply R&D spending
        const weeklyRD = calculateWeeklySpending(company, 'rd', state.macro);
        if (weeklyRD > 0) {
            const prefs = INDUSTRY_BUDGET_PREFERENCES[company.industry];
            const rdMin = getMinAdvisable(prefs.rdGuidance, prefs.rdMin ?? 10);
            const rdEffectiveness = getSpendingEffectivenessMultiplier(
                company.weeklyBudget.rdPercent,
                rdMin
            );
            CorporateCalculator.updateProductQuality(company, weeklyRD * rdEffectiveness, state.macro);
            if (company.techState.rdFocus) {
                applyRDInvestment(company, weeklyRD, company.techState.rdFocus, state.macro);
            }
            const costPerPatent =
                RD_BASE_COST_PER_PATENT * getPurchasingPowerMultiplier(state.macro);
            const discoveredPatent = applyRDToPatents(company, weeklyRD, costPerPatent);
            if (discoveredPatent) {
                appendEvent(state, {
                    id: uuidv4(),
                    type: 'patent_discovered',
                    timestamp: new Date(state.currentDate),
                    title: discoveredPatent.name,
                    description: discoveredPatent.description,
                    companyId: company.id,
                    companyName: company.name,
                    data: { patentId: discoveredPatent.id }
                });
            }
        }

        // 3. Apply marketing spending
        const weeklyMarketing = calculateWeeklySpending(company, 'marketing', state.macro);
        if (weeklyMarketing > 0) {
            const prefs = INDUSTRY_BUDGET_PREFERENCES[company.industry];
            const mktMin = getMinAdvisable(prefs.marketingGuidance, 5);
            const mktEffectiveness = getSpendingEffectivenessMultiplier(
                company.weeklyBudget.marketingPercent,
                mktMin
            );
            CorporateCalculator.updateBrandStrength(
                company,
                weeklyMarketing * mktEffectiveness,
                state.macro
            );
        }
        const brandDecay = getWeeklyBrandDecay(company);
        if (brandDecay > 0) {
            company.brandStrength = Math.max(0, company.brandStrength - brandDecay);
        }
        const brandCap = getMaxAchievableBrand(company.weeklyBudget, company.industry);
        if (company.brandStrength < BRAND_RECOVERY_THRESHOLD && brandDecay === 0) {
            company.brandStrength = Math.min(
                brandCap,
                company.brandStrength + BRAND_RECOVERY_BONUS_PER_WEEK
            );
        }

        // 4. Apply engineering spending
        const weeklyEngineering = calculateWeeklySpending(company, 'engineering', state.macro);
        if (weeklyEngineering > 0) {
            applyEngineeringEffects(company, weeklyEngineering);
        }

        // 5. Apply manufacturing spending
        const weeklyManufacturing = calculateWeeklySpending(company, 'manufacturing', state.macro);
        if (weeklyManufacturing > 0) {
            applyManufacturingEffects(company, weeklyManufacturing);
        }
        const qualityDecay = getWeeklyQualityDecay(company);
        if (qualityDecay > 0) {
            company.productQuality = Math.max(0, company.productQuality - qualityDecay);
        }
        const qualityCap = getMaxAchievableQuality(company.weeklyBudget, company.industry);
        if (company.productQuality < QUALITY_RECOVERY_THRESHOLD && qualityDecay === 0) {
            company.productQuality = Math.min(
                qualityCap,
                company.productQuality + QUALITY_RECOVERY_BONUS_PER_WEEK
            );
        }
        company.productQuality = Math.min(company.productQuality, qualityCap);
        company.brandStrength = Math.min(company.brandStrength, brandCap);

        // 6. Process investment orders
        if (company.weeklyBudget.investmentOrders.length > 0) {
            processInvestmentOrders(company, state.macro, state.companies);
            company.weeklyBudget.investmentOrders = []; // Clear processed orders
        }

        // 7. Process loans
        processLoans(company);

        // 8. Process AI stock buyback (under Bitcoin standard)
        const buybackAmount = company.weeklyBudget.stockBuybackAmount ?? 0;
        if (company.isAI && buybackAmount > 0 && company.sharePrice > 0 && company.cash >= buybackAmount) {
            const sharesToRetire = Math.floor(buybackAmount / company.sharePrice);
            const newSharesOutstanding = company.sharesOutstanding - sharesToRetire;
            if (sharesToRetire > 0 && newSharesOutstanding >= MIN_SHARES_OUTSTANDING) {
                company.cash -= buybackAmount;
                company.sharesOutstanding = newSharesOutstanding;
                company.sharePrice = company.valuation / company.sharesOutstanding;
                const portfolioValue = calculatePortfolioValue(
                    company.portfolio,
                    state.macro,
                    state.companies
                );
                company.netWorth =
                    company.cash +
                    company.valuation +
                    portfolioValue -
                    (company.totalDebt ?? 0);
            }
        }
        if (company.weeklyBudget.stockBuybackAmount != null) {
            company.weeklyBudget.stockBuybackAmount = 0;
        }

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
    const minAdvisable = getMinAdvisable(prefs.marketingGuidance, 5);
    const threshold = Math.max(getMarketingOutlierBelow(prefs), minAdvisable);
    if (company.weeklyBudget.marketingPercent >= threshold) return 0;
    let base = BRAND_DECAY_PER_MONTH / WEEKS_PER_MONTH;
    if (company.weeklyBudget.marketingPercent === 0) {
        base += BRAND_DECAY_EXTRA_WHEN_ZERO_PER_MONTH / WEEKS_PER_MONTH;
    }
    const belowThresholdScale = 1 + (threshold - company.weeklyBudget.marketingPercent) / Math.max(1, threshold);
    const qualityDecayMultiplier = 1 + (1 - company.productQuality / 100) * 0.5;
    return base * belowThresholdScale * qualityDecayMultiplier;
}

export function getWeeklyQualityDecay(company: Company): number {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[company.industry];
    const engMin = getMinAdvisable(prefs.engineeringGuidance, 10);
    const mfgMin = getMinAdvisable(prefs.manufacturingGuidance, 3);
    const combinedMin = engMin + mfgMin;
    const threshold = Math.max(getEngMfgOutlierBelow(prefs), combinedMin);
    const engMfgSum = company.weeklyBudget.engineeringPercent + company.weeklyBudget.manufacturingPercent;
    if (engMfgSum >= threshold) return 0;
    const base = QUALITY_DECAY_PER_MONTH / WEEKS_PER_MONTH;
    const belowThresholdScale = 1 + (threshold - engMfgSum) / Math.max(1, threshold);
    return base * QUALITY_DECAY_MULTIPLIER_WHEN_LOW_ENG_MFG * belowThresholdScale;
}

/**
 * Calculate weekly spending for a category
 */
function calculateWeeklySpending(
    company: Company,
    category: 'rd' | 'marketing' | 'engineering' | 'manufacturing',
    macro?: GameState['macro']
): number {
    const discretionary =
        company.weeklyBudgetRemaining !== undefined
            ? company.weeklyBudgetRemaining
            : CorporateCalculator.calculateSmoothedWeeklyDiscretionary(company, macro);
    const percent =
        category === 'rd'
            ? company.weeklyBudget.rdPercent
            : category === 'marketing'
              ? company.weeklyBudget.marketingPercent
              : category === 'engineering'
                  ? company.weeklyBudget.engineeringPercent
                  : company.weeklyBudget.manufacturingPercent;
    return discretionary * (percent / 100);
}

/**
 * Apply engineering spending effects (quality gain scaled by allocation adequacy)
 */
function applyEngineeringEffects(company: Company, engineeringSpend: number): void {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[company.industry];
    const engAdequate = getEngineeringAdequatePercent(prefs);
    const engEffectiveness = getSpendingEffectivenessMultiplier(
        company.weeklyBudget.engineeringPercent,
        engAdequate
    );
    const rawQualityIncrease = (engineeringSpend / 1_000_000) * 0.8 * engEffectiveness;
    const effective = CorporateCalculator.effectiveQualityGain(
        company.productQuality,
        rawQualityIncrease
    );
    company.productQuality = Math.min(100, company.productQuality + effective);
}

/**
 * Apply manufacturing spending effects (quality and brand gains scaled by allocation adequacy)
 */
function applyManufacturingEffects(company: Company, manufacturingSpend: number): void {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[company.industry];
    const mfgAdequate = getManufacturingAdequatePercent(prefs);
    const mfgEffectiveness = getSpendingEffectivenessMultiplier(
        company.weeklyBudget.manufacturingPercent,
        mfgAdequate
    );
    const rawQualityIncrease = (manufacturingSpend / 1_000_000) * 0.5 * mfgEffectiveness;
    const effectiveQuality = CorporateCalculator.effectiveQualityGain(
        company.productQuality,
        rawQualityIncrease
    );
    company.productQuality = Math.min(100, company.productQuality + effectiveQuality);

    const rawBrandIncrease = (manufacturingSpend / 1_000_000) * 0.3 * mfgEffectiveness;
    const effectiveBrand = CorporateCalculator.effectiveBrandGain(
        company.brandStrength,
        rawBrandIncrease
    );
    company.brandStrength = Math.min(100, company.brandStrength + effectiveBrand);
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
