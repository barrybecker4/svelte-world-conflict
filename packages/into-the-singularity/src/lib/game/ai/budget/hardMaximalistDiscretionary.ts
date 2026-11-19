import type { Industry, WeeklyBudget } from '#lib/game/types.js';
import { getReservePercent } from '#lib/game/types.js';
import {
    INDUSTRY_BUDGET_PREFERENCES,
    getEngineeringAdequatePercent,
    getManufacturingAdequatePercent,
    getMarketingPercentThresholdForZeroBrandDecay,
    getMinAdvisable
} from '#lib/game/constants/industryBudgetPreferences.js';
import { getMinimumMarketingPercentForMaxAchievableBrandFloor } from '#lib/game/constants/budget/guidance.js';

const MAX_RESERVE_PERCENT = 30;

function ceilTwoDecimals(n: number): number {
    return Math.ceil(n * 100) / 100;
}

/** Minimum marketing % so weekly brand decay is zero and max-achievable brand stays at least 90%. */
export function getHardMaximalistMinMarketingPercent(industry: Industry): number {
    const decay = getMarketingPercentThresholdForZeroBrandDecay(industry);
    const cap90 = getMinimumMarketingPercentForMaxAchievableBrandFloor(industry, 90);
    return ceilTwoDecimals(Math.max(decay, cap90));
}

function engineeringFloor(industry: Industry): number {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];
    return Math.max(getMinAdvisable(prefs.engineeringGuidance, 10), prefs.engineeringMin ?? 0);
}

function manufacturingFloor(industry: Industry): number {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];
    return Math.max(getMinAdvisable(prefs.manufacturingGuidance, 3), prefs.manufacturingMin ?? 0);
}

function rdFloor(industry: Industry): number {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];
    return prefs.rdMin ?? 10;
}

/**
 * When reserve exceeds 30%, move the excess into engineering/manufacturing (weighted by adequate percents)
 * so `getReserveGrowthPenalty` does not apply.
 */
export function rebalanceHardMaximalistReserveToEngMfg(budget: WeeklyBudget, industry: Industry): void {
    let reserve = getReservePercent(budget);
    if (reserve <= MAX_RESERVE_PERCENT) return;

    const add = reserve - MAX_RESERVE_PERCENT;
    const prefs = INDUSTRY_BUDGET_PREFERENCES[industry];
    const engA = getEngineeringAdequatePercent(prefs);
    const mfgA = getManufacturingAdequatePercent(prefs);
    const w = engA + mfgA;
    if (w > 0) {
        budget.engineeringPercent += add * (engA / w);
        budget.manufacturingPercent += add * (mfgA / w);
    } else {
        budget.engineeringPercent += add / 2;
        budget.manufacturingPercent += add / 2;
    }
}

/**
 * Ensure marketing is at least the hard-maximalist floor; if the four-way sum exceeds 100, trim RD then
 * engineering then manufacturing, respecting industry floors.
 */
export function enforceHardMaximalistMarketingFloor(budget: WeeklyBudget, industry: Industry): void {
    const floor = getHardMaximalistMinMarketingPercent(industry);
    if (budget.marketingPercent < floor) {
        budget.marketingPercent = floor;
    }

    const sumFour = (): number =>
        budget.rdPercent + budget.marketingPercent + budget.engineeringPercent + budget.manufacturingPercent;

    let guard = 0;
    while (sumFour() > 100 + 1e-6 && guard < 200) {
        guard += 1;
        const over = sumFour() - 100;
        const rdMin = rdFloor(industry);
        const engMin = engineeringFloor(industry);
        const mfgMin = manufacturingFloor(industry);

        if (budget.rdPercent > rdMin) {
            const t = Math.min(over, budget.rdPercent - rdMin);
            budget.rdPercent -= t;
            continue;
        }
        if (budget.engineeringPercent > engMin) {
            const t = Math.min(over, budget.engineeringPercent - engMin);
            budget.engineeringPercent -= t;
            continue;
        }
        if (budget.manufacturingPercent > mfgMin) {
            const t = Math.min(over, budget.manufacturingPercent - mfgMin);
            budget.manufacturingPercent -= t;
            continue;
        }
        break;
    }
}

/**
 * If the four discretionary percents sum above 100, scale RD/engineering/manufacturing only so marketing
 * (already at least the hard-maximalist floor) is not reduced.
 */
export function scaleDiscretionaryIfOver100HoldMarketing(budget: WeeklyBudget, industry: Industry): void {
    const floor = getHardMaximalistMinMarketingPercent(industry);
    budget.marketingPercent = Math.max(budget.marketingPercent, floor);
    const sumFour =
        budget.rdPercent + budget.marketingPercent + budget.engineeringPercent + budget.manufacturingPercent;
    if (sumFour <= 100 + 1e-9) return;
    const capRest = 100 - budget.marketingPercent;
    if (capRest <= 0) return;
    const sumThree = budget.rdPercent + budget.engineeringPercent + budget.manufacturingPercent;
    if (sumThree <= capRest) return;
    const scale = capRest / sumThree;
    budget.rdPercent *= scale;
    budget.engineeringPercent *= scale;
    budget.manufacturingPercent *= scale;
}
