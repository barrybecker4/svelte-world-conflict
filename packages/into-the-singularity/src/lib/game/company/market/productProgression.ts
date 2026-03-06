import type { Company, MacroState } from '$lib/game/types';
import {
    RND_DOLLARS_PER_QUALITY_POINT,
    MARKETING_DOLLARS_PER_BRAND_POINT
} from '$lib/game/constants/gameConstants';
import { getPurchasingPowerMultiplier } from '$lib/game/company/purchasingPower';

export function applyDiminishingReturns(currentValue: number, rawGain: number): number {
    if (currentValue >= 100 || rawGain <= 0) {
        return 0;
    }

    if (currentValue < 75) {
        return rawGain;
    }

    if (currentValue < 90) {
        const factor = 1 - ((currentValue - 75) / 15) * 0.7;
        return rawGain * factor;
    }

    return rawGain * 0.2;
}

export function effectiveQualityGain(currentQuality: number, rawGain: number): number {
    return applyDiminishingReturns(currentQuality, rawGain);
}

export function effectiveBrandGain(currentBrand: number, rawGain: number): number {
    return applyDiminishingReturns(currentBrand, rawGain);
}

function getAdjustedDollarsPerPoint(
    baseDollarsPerPoint: number,
    macro?: MacroState
): number {
    if (macro == null) {
        return baseDollarsPerPoint;
    }

    return baseDollarsPerPoint * getPurchasingPowerMultiplier(macro);
}

export function updateProductQuality(company: Company, rdSpend: number, macro?: MacroState): void {
    const dollarsPerPoint = getAdjustedDollarsPerPoint(RND_DOLLARS_PER_QUALITY_POINT, macro);
    const rawIncrease = rdSpend / dollarsPerPoint;
    const effectiveIncrease = effectiveQualityGain(company.productQuality, rawIncrease);
    company.productQuality = Math.min(100, company.productQuality + effectiveIncrease);
}

export function updateBrandStrength(company: Company, marketingSpend: number, macro?: MacroState): void {
    const dollarsPerPoint = getAdjustedDollarsPerPoint(
        MARKETING_DOLLARS_PER_BRAND_POINT,
        macro
    );
    const rawIncrease = marketingSpend / dollarsPerPoint;
    const effectiveIncrease = effectiveBrandGain(company.brandStrength, rawIncrease);
    company.brandStrength = Math.min(100, company.brandStrength + effectiveIncrease);
}
