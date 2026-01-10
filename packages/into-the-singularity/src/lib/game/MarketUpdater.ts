// Market price simulation and updates

import type { MacroState } from './types';

export type TradableAsset =
    | 'stock_index'
    | 'bond_index'
    | 'gold'
    | 'bitcoin'
    | 'real_estate';

interface AssetConfig {
    name: string;
    volatility: number;
    baseReturn: number | ((macro: MacroState) => number);
    drivers: string[];
}

const ASSET_CONFIGS: Record<TradableAsset, AssetConfig> = {
    stock_index: {
        name: 'Global Stock Index',
        volatility: 0.15, // Annual volatility
        baseReturn: (macro) => macro.inflationRate + 0.06, // 6% above inflation
        drivers: ['gdp_growth', 'interest_rates', 'sentiment', 'ai_productivity'],
    },
    bond_index: {
        name: 'Bond Index',
        volatility: 0.05, // Annual volatility
        baseReturn: (macro) => macro.interestRate, // Yield matches fed rate
        drivers: ['interest_rates', 'inflation', 'credit_risk'],
    },
    gold: {
        name: 'Gold',
        volatility: 0.12, // Annual volatility
        baseReturn: (macro) => macro.inflationRate, // Preserve purchasing power
        drivers: ['inflation', 'fear', 'fiat_confidence', 'real_rates'],
    },
    bitcoin: {
        name: 'Bitcoin',
        volatility: 0.60, // Annual volatility, decreases with adoption
        baseReturn: (macro) => macro.inflationRate, // Grows relative to inflation (fixed supply)
        drivers: ['adoption', 'fiat_confidence', 'regulatory', 'halving_cycle', 'ai_productivity'],
    },
    real_estate: {
        name: 'Real Estate Index',
        volatility: 0.08, // Annual volatility
        baseReturn: (macro) => macro.inflationRate + 0.02, // 2% above inflation
        drivers: ['interest_rates', 'population', 'income_growth', 'btc_standard'],
    },
};

// Track previous interest rate for bond price inverse correlation
let previousInterestRate: number | null = null;

/**
 * Map TradableAsset keys to camelCase property names in assetPrices
 */
function getAssetPriceKey(asset: TradableAsset): keyof MacroState['assetPrices'] {
    const mapping: Record<TradableAsset, keyof MacroState['assetPrices']> = {
        stock_index: 'stockIndex',
        bond_index: 'bondIndex',
        gold: 'gold',
        bitcoin: 'bitcoin',
        real_estate: 'realEstate',
    };
    return mapping[asset];
}

/**
 * Generate a normally distributed random number (Box-Muller transform)
 */
function normalRandom(): number {
    // Use Box-Muller transform for normal distribution
    const u1 = Math.random();
    const u2 = Math.random();
    return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

/**
 * Calculate expected return for an asset based on macro conditions
 */
function calculateExpectedReturn(asset: TradableAsset, macro: MacroState): number {
    const config = ASSET_CONFIGS[asset];
    const baseReturn = typeof config.baseReturn === 'function'
        ? config.baseReturn(macro)
        : config.baseReturn;

    let returnAdjustment = 0;

    switch (asset) {
        case 'stock_index':
            // Base: inflation + 6%
            // Additional adjustments for GDP growth, interest rates (inverse), sentiment, AI productivity
            returnAdjustment =
                macro.gdpGrowthRate * 0.5 + // Secondary factor
                -macro.interestRate * 0.3 + // Inverse correlation (higher rates = lower stock returns)
                (macro.marketSentiment - 0.5) * 0.08 + // Sentiment effect
                macro.aiProductivityGain * 0.03; // AI productivity boost
            break;

        case 'bond_index':
            // Base: interestRate (yield matches fed rate)
            // Bond prices are inversely correlated with interest rate changes
            // This is handled separately in updateMarketPrices via price adjustment
            // Additional adjustments for inflation (negative), credit risk
            returnAdjustment =
                -macro.inflationRate * 0.2 + // Inflation erodes real returns
                (1 - macro.politicalStability) * 0.01; // Credit risk
            break;

        case 'gold':
            // Base: inflationRate (preserve purchasing power)
            // Additional adjustments for fear, fiat confidence (inverse), real rates
            const realRate = macro.interestRate - macro.inflationRate;
            returnAdjustment =
                macro.fearIndex * 0.25 + // Fear drives gold demand
                (1 - macro.fiatConfidence / 100) * 0.15 + // Loss of fiat confidence
                -realRate * 0.08; // Higher real rates reduce gold appeal
            break;

        case 'bitcoin':
            // Base: inflationRate (grows relative to inflation due to fixed supply)
            // Additional adjustments for adoption, fiat confidence (inverse), AI productivity
            const adoptionFactor = macro.bitcoinAdoption / 100;
            returnAdjustment =
                adoptionFactor * 0.12 + // Adoption drives demand
                (1 - macro.fiatConfidence / 100) * 0.08 + // Loss of fiat confidence
                macro.aiProductivityGain * 0.03; // AI productivity boost
            break;

        case 'real_estate':
            // Base: inflationRate + 2%
            // Additional adjustments for interest rates (inverse), population growth, income growth
            // Under Bitcoin standard, real estate may depreciate
            const btcPenalty = macro.monetaryStandard === 'bitcoin' ? -0.05 : 0;
            returnAdjustment =
                -macro.interestRate * 0.4 + // Inverse correlation (higher rates = lower real estate)
                (macro.globalPopulation / 8_000_000_000 - 1) * 0.015 + // Population growth
                macro.gdpGrowthRate * 0.2 + // Income growth
                btcPenalty; // Bitcoin standard effect
            break;
    }

    return baseReturn + returnAdjustment;
}

/**
 * Update market prices for all assets
 * Called daily in simulation
 */
export function updateMarketPrices(macro: MacroState): void {
    const assets: TradableAsset[] = ['stock_index', 'bond_index', 'gold', 'bitcoin', 'real_estate'];

    // Track interest rate change for bond price inverse correlation
    const interestRateChange = previousInterestRate !== null
        ? macro.interestRate - previousInterestRate
        : 0;
    previousInterestRate = macro.interestRate;

    // Bond duration factor (average bond maturity in years)
    // Higher duration = more price sensitivity to rate changes
    const bondDuration = 7; // 7-year average duration

    for (const asset of assets) {
        const config = ASSET_CONFIGS[asset];
        const priceKey = getAssetPriceKey(asset);
        const currentPrice = macro.assetPrices[priceKey] || 0;

        if (currentPrice <= 0) continue; // Skip if price not initialized

        // Calculate expected annual return
        let expectedReturn = calculateExpectedReturn(asset, macro);

        // Convert annual return to daily return
        const dailyReturn = expectedReturn / 365;

        // Special handling for bonds: inverse correlation with interest rate changes
        // This is a direct price adjustment, not a return adjustment
        let bondPriceMultiplier = 1.0;
        if (asset === 'bond_index' && interestRateChange !== 0) {
            // When interest rates rise, bond prices fall (and vice versa)
            // Price change = -duration * interest rate change
            // This is an immediate price adjustment, not spread over time
            const bondPriceAdjustment = -interestRateChange * bondDuration;
            bondPriceMultiplier = 1 + bondPriceAdjustment;
        }

        // Calculate daily volatility from annual volatility
        // Daily volatility = annual volatility / sqrt(365)
        let annualVolatility = config.volatility;
        if (asset === 'bitcoin') {
            // Bitcoin volatility decreases with adoption
            annualVolatility = config.volatility * (1 - macro.bitcoinAdoption / 200);
        }
        const dailyVolatility = annualVolatility / Math.sqrt(365);

        // Apply volatility using normal distribution (geometric Brownian motion)
        const randomShock = normalRandom() * dailyVolatility;
        const randomFactor = 1 + randomShock;

        // Update price: geometric Brownian motion model
        // newPrice = currentPrice * exp(dailyReturn - 0.5 * dailyVolatility^2) * (1 + randomShock)
        // Simplified to: currentPrice * (1 + dailyReturn) * (1 + randomShock)
        // The -0.5 * dailyVolatility^2 term is small for daily returns, so we omit it
        let newPrice = currentPrice * (1 + dailyReturn) * randomFactor;
        
        // Apply bond price adjustment for interest rate changes (immediate price impact)
        if (asset === 'bond_index') {
            newPrice *= bondPriceMultiplier;
        }
        
        macro.assetPrices[priceKey] = Math.max(0.01, newPrice); // Prevent negative prices
    }
}

/**
 * Get asset name
 */
export function getAssetName(asset: TradableAsset): string {
    return ASSET_CONFIGS[asset].name;
}

/**
 * Get asset volatility
 */
export function getAssetVolatility(asset: TradableAsset, macro: MacroState): number {
    const config = ASSET_CONFIGS[asset];
    if (asset === 'bitcoin') {
        return config.volatility * (1 - macro.bitcoinAdoption / 200);
    }
    return config.volatility;
}
