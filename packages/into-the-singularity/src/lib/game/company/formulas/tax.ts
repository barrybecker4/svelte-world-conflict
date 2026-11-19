import type { Company, MacroState } from '#lib/game/types.js';
import { DAYS_PER_YEAR, CORPORATE_TAX_FLAT_RATE } from '#lib/game/constants/gameConstants.js';
import {
    getCorporateAnnualBaseFee,
    getInflationAdjustedBracketThreshold,
    CORPORATE_TAX_PROGRESSIVE_BRACKETS
} from '#lib/game/constants/game/corporateTax.js';

export interface CorporateTaxBreakdown {
    dailyIncomeTax: number;
    dailyBaseFee: number;
    totalDailyTax: number;
    effectiveRate: number;
    /** When progressive: the statutory bracket rate (10%, 25%, 40%) for display. */
    statutoryBracketRate?: number;
}

function annualRevenueForTax(company: Company, dailyRevenue: number): number {
    return company.trailingAnnualRevenue > 0 ? company.trailingAnnualRevenue : dailyRevenue * DAYS_PER_YEAR;
}

function computeDailyBaseFee(company: Company, macro: MacroState, dailyRevenue: number): number {
    const annualRevenue = annualRevenueForTax(company, dailyRevenue);
    const baseFeeAnnualRaw = getCorporateAnnualBaseFee(macro);
    const baseFeeAnnual = annualRevenue > 0 ? Math.min(baseFeeAnnualRaw, annualRevenue * 0.03) : 0;
    return baseFeeAnnual / DAYS_PER_YEAR;
}

function computeDailyIncomeTax(
    company: Company,
    macro: MacroState,
    dailyRevenue: number,
    profitBeforeTax: number,
    preTaxDailyCosts: number
): { dailyIncomeTax: number; statutoryBracketRate?: number } {
    const annualRevenueEst = annualRevenueForTax(company, dailyRevenue);
    const annualProfitEst = annualRevenueEst - preTaxDailyCosts * DAYS_PER_YEAR;

    if (macro.corporateTaxPolicy === 'progressive' && annualProfitEst > 0) {
        const annualTax = calculateProgressiveAnnualTax(annualProfitEst, macro);
        return {
            dailyIncomeTax: annualTax / DAYS_PER_YEAR,
            statutoryBracketRate: getStatutoryBracketRate(annualProfitEst, macro)
        };
    }

    const flatRate = macro.corporateTaxRateFlat ?? CORPORATE_TAX_FLAT_RATE;
    return { dailyIncomeTax: profitBeforeTax * flatRate };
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
export function getStatutoryBracketRate(annualProfitEst: number, macro: MacroState): number | undefined {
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
    const dailyBaseFee = computeDailyBaseFee(company, macro, dailyRevenue);

    if (profitBeforeTax <= 0) {
        return {
            dailyIncomeTax: 0,
            dailyBaseFee,
            totalDailyTax: dailyBaseFee,
            effectiveRate: 0
        };
    }

    const { dailyIncomeTax, statutoryBracketRate } = computeDailyIncomeTax(
        company,
        macro,
        dailyRevenue,
        profitBeforeTax,
        preTaxDailyCosts
    );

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
