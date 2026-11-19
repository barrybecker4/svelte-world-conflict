import type { Company, GameState } from '#lib/game/types.js';
import { CorporateCalculator } from '#lib/game/company/CorporateCalculator.js';
import {
    QUALITY_RECOVERY_BONUS_PER_WEEK,
    QUALITY_RECOVERY_THRESHOLD,
    BRAND_RECOVERY_BONUS_PER_WEEK,
    BRAND_RECOVERY_THRESHOLD
} from '#lib/game/constants/gameConstants.js';
import {
    INDUSTRY_BUDGET_PREFERENCES,
    getSpendingEffectivenessMultiplier,
    getMinAdvisable,
    getEngineeringAdequatePercent,
    getManufacturingAdequatePercent,
    getMaxAchievableQuality,
    getMaxAchievableBrand
} from '#lib/game/constants/industryBudgetPreferences.js';
import { getWeeklyBrandDecay, getWeeklyQualityDecay } from '#lib/game/weekly/brandQualityDecay.js';
import { calculateWeeklySpending } from './weeklySpendHelpers';

export function applyWeeklyMarketingBrandEngineeringManufacturing(company: Company, state: GameState): void {
    const weeklyMarketing = calculateWeeklySpending(company, 'marketing', state.macro);
    if (weeklyMarketing > 0) {
        const prefs = INDUSTRY_BUDGET_PREFERENCES[company.industry];
        const mktMin = getMinAdvisable(prefs.marketingGuidance, 5);
        const mktEffectiveness = getSpendingEffectivenessMultiplier(company.weeklyBudget.marketingPercent, mktMin);
        CorporateCalculator.updateBrandStrength(company, weeklyMarketing * mktEffectiveness, state.macro);
    }
    const brandDecay = getWeeklyBrandDecay(company);
    if (brandDecay > 0) {
        company.brandStrength = Math.max(0, company.brandStrength - brandDecay);
    }
    const brandCap = getMaxAchievableBrand(company.weeklyBudget, company.industry);
    if (company.brandStrength < BRAND_RECOVERY_THRESHOLD && brandDecay === 0) {
        company.brandStrength = Math.min(brandCap, company.brandStrength + BRAND_RECOVERY_BONUS_PER_WEEK);
    }

    const weeklyEngineering = calculateWeeklySpending(company, 'engineering', state.macro);
    if (weeklyEngineering > 0) applyEngineeringEffects(company, weeklyEngineering);

    const weeklyManufacturing = calculateWeeklySpending(company, 'manufacturing', state.macro);
    if (weeklyManufacturing > 0) applyManufacturingEffects(company, weeklyManufacturing);

    const qualityDecay = getWeeklyQualityDecay(company);
    if (qualityDecay > 0) {
        company.productQuality = Math.max(0, company.productQuality - qualityDecay);
    }
    const qualityCap = getMaxAchievableQuality(company.weeklyBudget, company.industry);
    if (company.productQuality < QUALITY_RECOVERY_THRESHOLD && qualityDecay === 0) {
        company.productQuality = Math.min(qualityCap, company.productQuality + QUALITY_RECOVERY_BONUS_PER_WEEK);
    }
    company.productQuality = Math.min(company.productQuality, qualityCap);
    company.brandStrength = Math.min(company.brandStrength, brandCap);
}

function applyEngineeringEffects(company: Company, engineeringSpend: number): void {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[company.industry];
    const engAdequate = getEngineeringAdequatePercent(prefs);
    const engEffectiveness = getSpendingEffectivenessMultiplier(company.weeklyBudget.engineeringPercent, engAdequate);
    const rawQualityIncrease = (engineeringSpend / 1_000_000) * 0.8 * engEffectiveness;
    const effective = CorporateCalculator.effectiveQualityGain(company.productQuality, rawQualityIncrease);
    company.productQuality = Math.min(100, company.productQuality + effective);
}

function applyManufacturingEffects(company: Company, manufacturingSpend: number): void {
    const prefs = INDUSTRY_BUDGET_PREFERENCES[company.industry];
    const mfgAdequate = getManufacturingAdequatePercent(prefs);
    const mfgEffectiveness = getSpendingEffectivenessMultiplier(company.weeklyBudget.manufacturingPercent, mfgAdequate);
    const rawQualityIncrease = (manufacturingSpend / 1_000_000) * 0.5 * mfgEffectiveness;
    const effectiveQuality = CorporateCalculator.effectiveQualityGain(company.productQuality, rawQualityIncrease);
    company.productQuality = Math.min(100, company.productQuality + effectiveQuality);

    const rawBrandIncrease = (manufacturingSpend / 1_000_000) * 0.3 * mfgEffectiveness;
    const effectiveBrand = CorporateCalculator.effectiveBrandGain(company.brandStrength, rawBrandIncrease);
    company.brandStrength = Math.min(100, company.brandStrength + effectiveBrand);
}
