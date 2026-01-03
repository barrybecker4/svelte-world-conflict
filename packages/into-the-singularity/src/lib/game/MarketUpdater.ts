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
        volatility: 0.15,
        baseReturn: 0.07,
        drivers: ['gdp_growth', 'interest_rates', 'sentiment', 'ai_productivity'],
    },
    bond_index: {
        name: 'Bond Index',
        volatility: 0.05,
        baseReturn: (macro) => macro.interestRate,
        drivers: ['interest_rates', 'inflation', 'credit_risk'],
    },
    gold: {
        name: 'Gold',
        volatility: 0.12,
        baseReturn: 0,
        drivers: ['inflation', 'fear', 'fiat_confidence', 'real_rates'],
    },
    bitcoin: {
        name: 'Bitcoin',
        volatility: 0.60, // Decreases with adoption
        baseReturn: (macro) => macro.bitcoinAdoption * 0.01,
        drivers: ['adoption', 'fiat_confidence', 'regulatory', 'halving_cycle', 'ai_productivity'],
    },
    real_estate: {
        name: 'Real Estate Index',
        volatility: 0.08,
        baseReturn: 0.03,
        drivers: ['interest_rates', 'population', 'income_growth', 'btc_standard'],
    },
};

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
            // Driven by GDP growth, interest rates (inverse), sentiment, AI productivity
            returnAdjustment = 
                macro.gdpGrowthRate * 2 +
                -macro.interestRate * 0.5 +
                (macro.marketSentiment - 0.5) * 0.1 +
                macro.aiProductivityGain * 0.05;
            break;
            
        case 'bond_index':
            // Driven by interest rates (positive), inflation (negative), credit risk
            returnAdjustment = 
                macro.interestRate * 0.8 +
                -macro.inflationRate * 0.3 +
                (1 - macro.politicalStability) * 0.02;
            break;
            
        case 'gold':
            // Driven by inflation, fear, fiat confidence (inverse), real rates
            const realRate = macro.interestRate - macro.inflationRate;
            returnAdjustment = 
                macro.inflationRate * 0.5 +
                macro.fearIndex * 0.3 +
                (1 - macro.fiatConfidence / 100) * 0.2 +
                -realRate * 0.1;
            break;
            
        case 'bitcoin':
            // Driven by adoption, fiat confidence (inverse), regulatory, AI productivity
            // Volatility decreases with adoption
            const adoptionFactor = macro.bitcoinAdoption / 100;
            returnAdjustment = 
                adoptionFactor * 0.15 +
                (1 - macro.fiatConfidence / 100) * 0.1 +
                macro.aiProductivityGain * 0.05;
            break;
            
        case 'real_estate':
            // Driven by interest rates (inverse), population growth, income growth
            // Under Bitcoin standard, real estate depreciates
            const btcPenalty = macro.monetaryStandard === 'bitcoin' ? -0.1 : 0;
            returnAdjustment = 
                -macro.interestRate * 0.5 +
                (macro.globalPopulation / 8_000_000_000 - 1) * 0.02 +
                macro.gdpGrowthRate * 0.3 +
                btcPenalty;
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
    
    for (const asset of assets) {
        const config = ASSET_CONFIGS[asset];
        const currentPrice = macro.assetPrices[asset] || 0;
        
        if (currentPrice <= 0) continue; // Skip if price not initialized
        
        // Calculate expected daily return
        const expectedReturn = calculateExpectedReturn(asset, macro);
        const dailyReturn = expectedReturn / 365;
        
        // Apply volatility (random walk)
        const volatility = asset === 'bitcoin' 
            ? config.volatility * (1 - macro.bitcoinAdoption / 200) // Volatility decreases with adoption
            : config.volatility;
        const randomFactor = 1 + (Math.random() - 0.5) * volatility * 2;
        
        // Update price
        const newPrice = currentPrice * (1 + dailyReturn) * randomFactor;
        macro.assetPrices[asset] = Math.max(0.01, newPrice); // Prevent negative prices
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

