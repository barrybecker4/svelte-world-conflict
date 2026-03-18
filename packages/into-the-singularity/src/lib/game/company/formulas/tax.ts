import type { Company, MacroState } from '$lib/game/types';
import { DAYS_PER_YEAR, CORPORATE_TAX_FLAT_RATE } from '$lib/game/constants/gameConstants';
import {
    getCorporateAnnualBaseFee,
    getInflationAdjustedBracketThreshold,
    CORPORATE_TAX_PROGRESSIVE_BRACKETS
} from '$lib/game/constants/game/corporateTax';

export interface CorporateTaxBreakdown {
    dailyIncomeTax: number;
    dailyBaseFee: number;
    totalDailyTax: number;
    effectiveRate: number;
    /** When progressive: the statutory bracket rate (10%, 25%, 40%) for display. */
    statutoryBracketRate?: number;
}

function calculateProgressiveAnnualTax(annualProfit: number, macro: MacroState): number {
    let tax = 0;
    let prevThreshold = 0;

    for (let i = 0; i < CORPORATE_TAX_PROGRESSIVE_BRACKETS.length; i++) {
        const { thresholdReal, rate } = CORPORATE_TAX_PROGRESSIVE_BRACKETS[i];
        const thresholdNom = getInflationAdjustedBracketThreshold(macro, thresholdReal);
        const bracketSize = Math.min(annualProfit, thresholdNom) - prevThreshold;
        if (bracketSize > 0) {
            tax += bracketSize * rate;
        }
        if (annualProfit <= thresholdNom) break;
        prevThreshold = thresholdNom;
    }

    return tax;
}

/** Return the statutory bracket rate for a given annual profit (for UI display). */
export function getStatutoryBracketRate(
    annualProfitEst: number,
    macro: MacroState
): number | undefined {
    if (macro.corporateTaxPolicy !== 'progressive' || annualProfitEst <= 0) return undefined;
    for (let i = 0; i < CORPORATE_TAX_PROGRESSIVE_BRACKETS.length; i++) {
        const { thresholdReal, rate } = CORPORATE_TAX_PROGRESSIVE_BRACKETS[i];
        const thresholdNom = getInflationAdjustedBracketThreshold(macro, thresholdReal);
        if (annualProfitEst <= thresholdNom) return rate;
    }
    return undefined;
}

export function calculateCorporateTaxes(
    company: Company,
    macro: MacroState,
    dailyRevenue: number,
    preTaxDailyCosts: number
): CorporateTaxBreakdown {
    const profitBeforeTax = dailyRevenue - preTaxDailyCosts;

    const annualRevenue =
        company.trailingAnnualRevenue > 0
            ? company.trailingAnnualRevenue
            : dailyRevenue * DAYS_PER_YEAR;

    const baseFeeAnnualRaw = getCorporateAnnualBaseFee(macro);
    const baseFeeAnnual =
        annualRevenue > 0 ? Math.min(baseFeeAnnualRaw, annualRevenue * 0.03) : 0;
    const dailyBaseFee = baseFeeAnnual / DAYS_PER_YEAR;

    if (profitBeforeTax <= 0) {
        return {
            dailyIncomeTax: 0,
            dailyBaseFee,
            totalDailyTax: dailyBaseFee,
            effectiveRate: 0
        };
    }

    const annualRevenueEst =
        company.trailingAnnualRevenue > 0 ? company.trailingAnnualRevenue : dailyRevenue * DAYS_PER_YEAR;
    const annualProfitEst = annualRevenueEst - preTaxDailyCosts * DAYS_PER_YEAR;

    let dailyIncomeTax: number;
    let statutoryBracketRate: number | undefined;
    if (macro.corporateTaxPolicy === 'progressive' && annualProfitEst > 0) {
        const annualTax = calculateProgressiveAnnualTax(annualProfitEst, macro);
        dailyIncomeTax = annualTax / DAYS_PER_YEAR;
        statutoryBracketRate = getStatutoryBracketRate(annualProfitEst, macro);
    } else {
        const flatRate = macro.corporateTaxRateFlat ?? CORPORATE_TAX_FLAT_RATE;
        dailyIncomeTax = profitBeforeTax * flatRate;
    }

    const totalDailyTax = dailyIncomeTax + dailyBaseFee;
    const effectiveRate = totalDailyTax / profitBeforeTax;

    return {
        dailyIncomeTax,
        dailyBaseFee,
        totalDailyTax,
        effectiveRate,
        statutoryBracketRate
    };
}

