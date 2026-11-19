import type { MacroState } from '#lib/game/types.js';
import type { TradableAsset } from '#lib/game/types/events/index.js';
import { calculateAIWorkforcePercentage } from '#lib/game/macro/macroIndicators.js';
import { calculateBitcoinReturnAdjustment, getLateFiatBitcoinHedgeRegimeWeight } from '../bitcoin';
import { getInflationAdjustedBaseline } from '../baselines';
import { isFiatOrTransitional } from '../monetaryStandard';

function belowBaselineAnnualPull(priceRatio: number, capAnnual: number, shortfallCoeff: number): number {
    if (priceRatio >= 1 || priceRatio <= 0) return 0;
    const shortfall = 1 - priceRatio;
    return Math.min(capAnnual, shortfall * shortfallCoeff);
}

function getUnemploymentImpact(unemploymentTrend: number, unemploymentRate: number): number {
    if (unemploymentTrend === 1 && unemploymentRate < 0.06) return 0.15;
    if (unemploymentRate > 0.08) return -(unemploymentRate - 0.05) * 0.5;
    if (unemploymentTrend === -1) return 0.1;
    return 0;
}

export function calculateStockReturnAdjustment(macro: MacroState): number {
    const unemploymentChange = macro.unemploymentRate - macro.previousUnemploymentRate;
    const unemploymentTrend = unemploymentChange > 0.001 ? 1 : unemploymentChange < -0.001 ? -1 : 0;
    const unemploymentImpact = getUnemploymentImpact(unemploymentTrend, macro.unemploymentRate);
    const lateFiatHedge = getLateFiatBitcoinHedgeRegimeWeight(macro);
    const riskOffRotation = lateFiatHedge * 0.055 * Math.max(0, macro.inflationRate - 0.04);
    return (
        macro.gdpGrowthRate * 0.8 +
        -macro.interestRate * 0.5 +
        -Math.max(0, macro.inflationRate - 0.03) * 0.4 +
        (macro.marketSentiment - 0.5) * 0.12 +
        macro.aiProductivityGain * 0.03 +
        -(macro.expectedInterestRate - macro.interestRate) * 0.3 +
        unemploymentImpact -
        riskOffRotation
    );
}

export function calculateBondReturnAdjustment(macro: MacroState): number {
    const normalizedFear = macro.fearIndex / 100;
    const normalizedStability = macro.politicalStability / 100;
    return -macro.inflationRate * 0.3 + (1 - normalizedStability) * 0.01 + -normalizedFear * 0.15;
}

const GOLD_BELOW_BASELINE_PULL_CAP_ANNUAL = 0.04;

function getGoldBaselineInPriceUnits(macro: MacroState): number {
    return getInflationAdjustedBaseline(macro, macro.initialGoldPrice, 2800);
}

export function calculateGoldReturnAdjustment(macro: MacroState, currentPrice: number): number {
    const realRate = macro.interestRate - macro.inflationRate;
    const normalizedFear = macro.fearIndex / 100;
    const raw =
        normalizedFear * 0.2 +
        (1 - macro.fiatConfidence / 100) * 0.1 +
        -realRate * 0.1 +
        (macro.fiatConfidence < 50 ? 0.05 : 0);
    const inflationAdjusted = getGoldBaselineInPriceUnits(macro);
    const priceRatio = inflationAdjusted > 0 ? currentPrice / inflationAdjusted : 0;
    let meanReversion = priceRatio > 3 ? Math.max(-0.15, -0.05 * (priceRatio - 3)) : 0;
    const goldTransmuted = (macro.occurredEventIds ?? []).includes('gold_transmutation');
    if (!goldTransmuted && isFiatOrTransitional(macro.monetaryStandard)) {
        meanReversion += belowBaselineAnnualPull(priceRatio, GOLD_BELOW_BASELINE_PULL_CAP_ANNUAL, 0.08);
    }
    return Math.max(-0.1, Math.min(0.15, raw + meanReversion));
}

const REAL_ESTATE_BELOW_BASELINE_PULL_CAP_ANNUAL = 0.08;
const REAL_ESTATE_BELOW_BASELINE_SHORTFALL_COEFF = 0.15;

function getRealEstateBaselineInPriceUnits(macro: MacroState): number {
    return getInflationAdjustedBaseline(macro, macro.initialRealEstateIndex, 400);
}

const REAL_ESTATE_HIGH_INFLATION_THRESHOLD = 0.15;
const REAL_ESTATE_HIGH_INFLATION_INTEREST_SCALE = 0.4;

export function calculateRealEstateReturnAdjustment(macro: MacroState, currentPrice: number): number {
    const btcPenalty = macro.monetaryStandard === 'bitcoin' ? -0.05 : 0;
    const highInflation =
        isFiatOrTransitional(macro.monetaryStandard) &&
        (macro.inflationRate ?? 0) >= REAL_ESTATE_HIGH_INFLATION_THRESHOLD;
    const interestScale = highInflation ? REAL_ESTATE_HIGH_INFLATION_INTEREST_SCALE : 1;
    let adjustment =
        -macro.interestRate * 0.6 * interestScale +
        -Math.max(0, macro.interestRate - 0.05) * 0.2 * interestScale +
        (macro.globalPopulation / 8_000_000_000 - 1) * 0.015 +
        macro.gdpGrowthRate * 0.2 +
        btcPenalty;
    if (isFiatOrTransitional(macro.monetaryStandard)) {
        const inflationAdjusted = getRealEstateBaselineInPriceUnits(macro);
        const priceRatio = inflationAdjusted > 0 ? currentPrice / inflationAdjusted : 0;
        adjustment += belowBaselineAnnualPull(
            priceRatio,
            REAL_ESTATE_BELOW_BASELINE_PULL_CAP_ANNUAL,
            REAL_ESTATE_BELOW_BASELINE_SHORTFALL_COEFF
        );
    }
    return adjustment;
}

export function calculateTradableReturnAdjustment(
    asset: TradableAsset,
    macro: MacroState,
    currentPrice: number,
    gameDate: Date,
    simulationDaysElapsed?: number
): number {
    switch (asset) {
        case 'stock_index':
            return calculateStockReturnAdjustment(macro);
        case 'bond_index':
            return calculateBondReturnAdjustment(macro);
        case 'gold':
            return calculateGoldReturnAdjustment(macro, currentPrice);
        case 'bitcoin':
            return calculateBitcoinReturnAdjustment(
                macro,
                currentPrice,
                gameDate.getFullYear(),
                calculateAIWorkforcePercentage(macro),
                simulationDaysElapsed
            );
        case 'real_estate':
            return calculateRealEstateReturnAdjustment(macro, currentPrice);
    }
}
