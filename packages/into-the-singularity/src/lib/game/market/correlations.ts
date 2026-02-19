// Asset correlation and random shock generation
//
// Asset prices are correlated: when stocks fall, bonds often rise (flight to safety).
// During crises, correlations shift toward positive (everything falls together).
// We store pairwise correlations and interpolate between baseline and crisis values.
//
// Daily price updates use correlated random shocks so movements feel realistic.
// We use stocks as the reference asset: one random shock drives the day, and shocks
// for bonds/gold/bitcoin/real-estate are generated with the formula
// Y = ρ·X + √(1−ρ²)·Z (correlation ρ, reference X, independent Z), scaled by volatility.

import type { MacroState } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';

/**
 * Generate a normally distributed random number (Box-Muller transform)
 */
export function normalRandom(): number {
    const u1 = Math.random();
    const u2 = Math.random();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

const CORRELATION_KEYS = [
    'stockBond',
    'stockGold',
    'stockBitcoin',
    'stockRealEstate',
    'bondGold',
    'bondBitcoin',
    'bondRealEstate',
    'goldBitcoin',
    'goldRealEstate',
    'bitcoinRealEstate'
] as const;

const BASELINE_CORRELATIONS: Record<(typeof CORRELATION_KEYS)[number], number> = {
    stockBond: -0.3,
    stockGold: -0.2,
    stockBitcoin: 0.4,
    stockRealEstate: 0.6,
    bondGold: 0.3,
    bondBitcoin: -0.2,
    bondRealEstate: -0.4,
    goldBitcoin: 0.1,
    goldRealEstate: 0.0,
    bitcoinRealEstate: 0.1
};

const CRISIS_CORRELATIONS: Record<(typeof CORRELATION_KEYS)[number], number> = {
    stockBond: 0.5,
    stockGold: 0.3,
    stockBitcoin: 0.6,
    stockRealEstate: 0.7,
    bondGold: 0.5,
    bondBitcoin: 0.2,
    bondRealEstate: 0.3,
    goldBitcoin: 0.4,
    goldRealEstate: 0.2,
    bitcoinRealEstate: 0.3
};

/**
 * Update dynamic asset correlations based on market stress.
 * During crises, correlations increase (everything falls together).
 */
export function updateAssetCorrelations(macro: MacroState): void {
    const stress = macro.marketStress;
    const fear = macro.fearIndex / 100;
    const combinedStress = Math.min(1.0, stress * 0.6 + fear * 0.4);

    for (const key of CORRELATION_KEYS) {
        const interpolated =
            BASELINE_CORRELATIONS[key] + (CRISIS_CORRELATIONS[key] - BASELINE_CORRELATIONS[key]) * combinedStress;
        macro.assetCorrelations[key] = Math.max(-1, Math.min(1, interpolated));
    }
}

/**
 * Get correlation between two assets
 */
export function getAssetCorrelation(asset1: TradableAsset, asset2: TradableAsset, macro: MacroState): number {
    const assets = [asset1, asset2].sort();
    const key = `${assets[0]}_${assets[1]}`;

    const correlationMap: Record<string, keyof MacroState['assetCorrelations']> = {
        bond_index_stock_index: 'stockBond',
        gold_stock_index: 'stockGold',
        bitcoin_stock_index: 'stockBitcoin',
        real_estate_stock_index: 'stockRealEstate',
        bond_index_gold: 'bondGold',
        bitcoin_bond_index: 'bondBitcoin',
        bond_index_real_estate: 'bondRealEstate',
        bitcoin_gold: 'goldBitcoin',
        gold_real_estate: 'goldRealEstate',
        bitcoin_real_estate: 'bitcoinRealEstate'
    };

    const correlationKey = correlationMap[key];
    if (correlationKey) {
        return macro.assetCorrelations[correlationKey];
    }
    return 0;
}

/**
 * Generate correlated random shocks for assets.
 * Uses Cholesky decomposition approach (simplified for 2-asset case).
 */
export function generateCorrelatedShock(
    _asset: TradableAsset,
    referenceAsset: TradableAsset | null,
    referenceShock: number | null,
    correlation: number,
    volatility: number
): number {
    if (!referenceAsset || referenceShock === null) {
        return normalRandom() * volatility;
    }

    const independentComponent = normalRandom();
    const correlatedShock =
        correlation * referenceShock + Math.sqrt(Math.max(0, 1 - correlation * correlation)) * independentComponent;
    return correlatedShock * volatility;
}

/**
 * Update correlation state: detect stress, update marketStress, update asset correlations.
 * Returns correlation breakdown flag and daily shock for stocks/bonds when in breakdown.
 */
export function updateCorrelationState(macro: MacroState): {
    isCorrelationBreakdown: boolean;
    correlationShock: number;
} {
    const isCorrelationBreakdown = macro.fearIndex > 70 && macro.inflationRate > 0.06;
    const normalizedFear = macro.fearIndex / 100;
    macro.marketStress = isCorrelationBreakdown
        ? Math.min(1.0, normalizedFear * 0.8 + (macro.inflationRate - 0.06) * 5)
        : 0;

    updateAssetCorrelations(macro);

    const correlationShock = isCorrelationBreakdown ? -(0.0002 + Math.random() * 0.0003) : 0;
    return { isCorrelationBreakdown, correlationShock };
}
