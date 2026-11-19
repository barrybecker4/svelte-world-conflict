import type { Company, MacroState } from '#lib/game/types.js';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION,
    GDP_VELOCITY_AT_BTC_TRANSITION,
    GDP_VELOCITY_MAX_EXTRA_FROM_AI
} from '#lib/game/constants/bitcoinConstants.js';
import { getEffectiveGlobalGdpBtc } from '#lib/game/company/market/tam.js';
import { getIndustryPriceSalesRatio } from '#lib/game/constants/gameConstants.js';
import { calculateBudgetAllocationEfficiency } from '#lib/game/constants/industryBudgetPreferences.js';
import { calculateAIWorkforcePercentage } from '#lib/game/macro/indicators/caps.js';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { calculateTechAdvantage } from '#lib/game/company/tech/techAdvantage.js';
import { getAnnualRevenue } from '#lib/game/company/formulas/revenue.js';
import { growthPremiumFromRevenueGrowthRate } from '#lib/game/company/formulas/growthPremium.js';
import { clampRevenueGrowthRate, computeRawRevenueGrowthRate } from '#lib/game/company/formulas/revenueGrowth.js';

function getMonetaryStandardAdjustment(macro: MacroState): number {
    if (macro.monetaryStandard === 'bitcoin') {
        return 0.2;
    }

    if (macro.monetaryStandard === 'transitional') {
        return 0.5;
    }

    return 1;
}

function applyNetCashToValuation(
    operationalValuation: number,
    company: Company,
    annualRevenue: number,
    monetaryStandard?: string
): number {
    const netCash = company.cash - (company.totalDebt ?? 0);
    const cashWeight = 0.5;
    let maxCashContribution = annualRevenue * 2;

    if (monetaryStandard === 'bitcoin' && netCash > 0) {
        maxCashContribution = Math.max(maxCashContribution, Math.min(netCash * cashWeight, annualRevenue * 10));
    }

    const netCashAdjustment = netCash >= 0 ? Math.min(maxCashContribution, netCash * cashWeight) : netCash * 0.8;

    return operationalValuation + netCashAdjustment;
}

function getCompanyBeta(companyId: string): number {
    const rng = new RandomNumberGenerator(companyId);
    return 0.6 + 0.4 * rng.next();
}

function applyStockIndexEvents(valuation: number, macro: MacroState, companyId: string): number {
    const stockIndexFactors = macro.stockIndexEventFactors;
    if (stockIndexFactors == null || Object.keys(stockIndexFactors).length === 0) {
        return valuation;
    }

    const eventFactor = Object.values(stockIndexFactors).reduce((product, factor) => {
        return product * factor;
    }, 1);
    const beta = getCompanyBeta(companyId);
    return valuation * (1 + (eventFactor - 1) * beta);
}

function getEffectiveVelocityForValuation(macro: MacroState): number {
    const aiShare = calculateAIWorkforcePercentage(macro);
    return GDP_VELOCITY_AT_BTC_TRANSITION + GDP_VELOCITY_MAX_EXTRA_FROM_AI * Math.sqrt(aiShare);
}

function calculateCommonValuationMultiple(company: Company, macro: MacroState): number {
    const basePSRatio = getIndustryPriceSalesRatio(company.industry, macro);
    const growthRate = clampRevenueGrowthRate(computeRawRevenueGrowthRate(company));
    const growthPremium = growthPremiumFromRevenueGrowthRate(growthRate);
    const budgetEfficiency = calculateBudgetAllocationEfficiency(company.weeklyBudget, company.industry);
    const effectiveGrowthPremium = growthPremium * (0.4 + 0.6 * budgetEfficiency);
    const profitFactor = company.profitMargin > 0 ? 1.2 : 0.8;
    const techPremium = 1 + calculateTechAdvantage(company, macro) * 0.7;
    const sentimentFactor = 1 + (macro.marketSentiment - 0.5) * 0.6;

    return (
        basePSRatio *
        effectiveGrowthPremium *
        profitFactor *
        techPremium *
        sentimentFactor *
        getMonetaryStandardAdjustment(macro) *
        budgetEfficiency
    );
}

function calculateBitcoinOperationalValuation(
    annualRevenue: number,
    macro: MacroState,
    effectiveMultiple: number,
    gdpBtcForShare: number
): number {
    if (gdpBtcForShare <= 0 || !Number.isFinite(gdpBtcForShare)) {
        return 0;
    }

    const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
    const allocableSupply = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
    const effectiveVelocity = getEffectiveVelocityForValuation(macro);
    const revenueShare = Math.min(1, annualRevenue / gdpBtcForShare);
    return allocableSupply * revenueShare * (effectiveMultiple / effectiveVelocity);
}

function calculateNominalOperationalValuation(annualRevenue: number, effectiveMultiple: number): number {
    return annualRevenue * effectiveMultiple;
}

function applyBitcoinEarningsCap(
    valuation: number,
    company: Company,
    annualRevenue: number,
    macro: MacroState
): number {
    if (macro.monetaryStandard !== 'bitcoin') {
        return valuation;
    }

    const annualEarnings = annualRevenue * company.profitMargin;
    const netCash = company.cash - (company.totalDebt ?? 0);
    if (annualEarnings <= 0 || netCash > annualRevenue * 2) {
        return valuation;
    }

    return Math.min(valuation, annualEarnings);
}

export function calculateValuation(company: Company, macro: MacroState): number {
    const annualRevenue = getAnnualRevenue(company, macro);
    if (annualRevenue <= 0) {
        return 0;
    }

    const effectiveMultiple = calculateCommonValuationMultiple(company, macro);
    const gdpBtcEffective = getEffectiveGlobalGdpBtc(macro);
    const operationalValuation =
        macro.monetaryStandard === 'bitcoin' && gdpBtcEffective > 0
            ? calculateBitcoinOperationalValuation(annualRevenue, macro, effectiveMultiple, gdpBtcEffective)
            : calculateNominalOperationalValuation(annualRevenue, effectiveMultiple);

    let valuation = applyNetCashToValuation(operationalValuation, company, annualRevenue, macro.monetaryStandard);
    valuation = applyStockIndexEvents(valuation, macro, company.id);
    valuation = applyBitcoinEarningsCap(valuation, company, annualRevenue, macro);
    return Math.max(0, valuation);
}
