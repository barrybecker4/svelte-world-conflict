import type { Industry, MacroState } from '#lib/game/types.js';

export const INDUSTRY_BASE_PS_RATIOS: Record<Industry, number> = {
    ai_ml: 20,
    robotics: 15,
    biotech: 25,
    energy: 8,
    finance: 12,
    semiconductors: 18,
    consumer_tech: 10,
    defense: 6
};

export function getIndustryPriceSalesRatio(industry: Industry, macro: MacroState): number {
    let ratio = INDUSTRY_BASE_PS_RATIOS[industry];
    if (macro.monetaryStandard === 'bitcoin') {
        return ratio * 0.25;
    }

    if (macro.monetaryStandard === 'transitional') {
        ratio *= 0.6;
    }

    return ratio;
}
