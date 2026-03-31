import type { Company, MacroState } from '$lib/game/types';
import { getIndustryPriceSalesRatio } from '$lib/game/constants/gameConstants';
import { getMilestone } from '$lib/game/techTree/techTreeMilestones';
import { getPatent, isPatentId } from '$lib/game/patents/patents';
import { getAnnualRevenue } from '$lib/game/company/formulas/revenue';
import { growthPremiumFromRevenueGrowthRate } from '$lib/game/company/formulas/growthPremium';
import { clampRevenueGrowthRate, computeRawRevenueGrowthRate } from '$lib/game/company/formulas/revenueGrowth';

export function suggestedLicenseValue(milestoneId: string, company: Company): number {
    const milestone = getMilestone(milestoneId);
    if (milestone == null) {
        return 0;
    }

    if (!company.techState.unlockedMilestones.includes(milestoneId)) {
        return 0;
    }

    if (company.valuation <= 0) {
        return 0;
    }

    const baseValue = company.valuation * 0.05;
    if (milestone.baseUnlockYear <= 2027) {
        return baseValue * 0.5;
    }

    if (milestone.baseUnlockYear >= 2036) {
        return baseValue * 1.5;
    }

    return baseValue;
}

export function suggestedPatentLicenseValue(patentId: string, licensor: Company, licensee: Company | null): number {
    const patent = getPatent(patentId);
    if (patent == null) {
        return 0;
    }

    if (!licensor.techState.unlockedPatents?.includes(patentId)) {
        return 0;
    }

    if (licensor.valuation <= 0) {
        return 0;
    }

    const baseValue = licensor.valuation * 0.05 * (patent.strength / 3);
    const licenseeMultiplier = licensee != null && patent.licenseeIndustries.includes(licensee.industry) ? 1.3 : 1;

    return baseValue * licenseeMultiplier;
}

export function suggestedLicensableValue(id: string, licensor: Company, licensee: Company | null): number {
    if (isPatentId(id)) {
        return suggestedPatentLicenseValue(id, licensor, licensee);
    }

    return suggestedLicenseValue(id, licensor);
}

export function suggestedBusinessUnitValue(revenueSharePercent: number, company: Company, macro: MacroState): number {
    if (revenueSharePercent <= 0 || revenueSharePercent > 100) {
        return 0;
    }

    const annualRevenue = getAnnualRevenue(company);
    if (annualRevenue <= 0) {
        return 0;
    }

    const basePSRatio = getIndustryPriceSalesRatio(company.industry, macro);
    const growthRate = clampRevenueGrowthRate(computeRawRevenueGrowthRate(company));
    const growthPremium = growthPremiumFromRevenueGrowthRate(growthRate);
    const sliceValue = (revenueSharePercent / 100) * annualRevenue * basePSRatio * growthPremium;
    return sliceValue * 0.8;
}
