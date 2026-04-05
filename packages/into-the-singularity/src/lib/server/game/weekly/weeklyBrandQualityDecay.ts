import type { Company } from '$lib/game/types';
import {
    BRAND_DECAY_PER_MONTH,
    BRAND_DECAY_EXTRA_WHEN_ZERO_PER_MONTH,
    QUALITY_DECAY_PER_MONTH,
    QUALITY_DECAY_MULTIPLIER_WHEN_LOW_ENG_MFG,
    WEEKS_PER_MONTH
} from '$lib/game/constants/gameConstants';
import {
    INDUSTRY_BUDGET_PREFERENCES,
    getMarketingOutlierBelow,
    getEngMfgOutlierBelow,
    getMinAdvisable
} from '$lib/game/constants/industryBudgetPreferences';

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
