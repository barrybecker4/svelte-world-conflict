// Market price simulation and updates

import type { MacroState } from './types';
import { BLACK_SWAN_EVENTS } from './events/eventCatalog';
import type { TradableAsset as EventTradableAsset } from './types/events';

/**
 * Calculate ongoing return modifiers from active events
 * Severe long-duration events apply additional daily return penalties
 */
function getEventReturnModifiers(asset: TradableAsset, macro: MacroState, currentDate: Date): number {
    let modifier = 0;
    
    for (const activeEvent of macro.activeEvents) {
        // Skip instant events
        if (activeEvent.endDate === null) continue;
        
        // Skip expired events
        if (activeEvent.endDate <= currentDate) continue;
        
        // Look up the event definition to get metadata
        const eventDef = BLACK_SWAN_EVENTS.find(e => e.id === activeEvent.id);
        if (!eventDef) continue;
        
        // Only apply ongoing modifiers for severe events (severity 3-5) that last > 1 month
        if (eventDef.severity < 3) continue;
        
        // Check if this event affects the asset using metadata
        const assetKey = asset as EventTradableAsset;
        if (eventDef.assetsAffected && eventDef.assetsAffected.includes(assetKey)) {
            // Apply daily return penalty based on severity
            // Severity 5: -0.02% daily (-7.3% annual) - major crisis
            // Severity 4: -0.015% daily (-5.48% annual) - significant crisis
            // Severity 3: -0.01% daily (-3.65% annual) - moderate crisis
            const dailyPenalty = eventDef.severity === 5 ? -0.0002 
                : eventDef.severity === 4 ? -0.00015 
                : -0.0001;
            modifier += dailyPenalty;
        }
    }
    
    return modifier;
}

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
 * Update dynamic asset correlations based on market stress
 * During crises, correlations increase (everything falls together)
 * During calm periods, correlations return to baseline
 */
function updateAssetCorrelations(macro: MacroState): void {
    const stress = macro.marketStress; // 0-1, higher = more stress
    const fear = macro.fearIndex / 100; // Convert to 0-1 scale
    
    // Combined stress indicator (0-1)
    const combinedStress = Math.min(1.0, (stress * 0.6 + fear * 0.4));
    
    // Baseline correlations (normal market conditions)
    const baseline = {
        stockBond: -0.3,
        stockGold: -0.2,
        stockBitcoin: 0.4,
        stockRealEstate: 0.6,
        bondGold: 0.3,
        bondBitcoin: -0.2,
        bondRealEstate: -0.4,
        goldBitcoin: 0.1,
        goldRealEstate: 0.0,
        bitcoinRealEstate: 0.1,
    };
    
    // Crisis correlations (high stress: everything becomes more correlated)
    // During crises, even normally negatively correlated assets can move together
    const crisis = {
        stockBond: 0.5, // Stocks and bonds fall together during severe crises
        stockGold: 0.3, // Gold may not rise as much during severe crises (liquidity needs)
        stockBitcoin: 0.6, // Both risk assets fall together
        stockRealEstate: 0.7, // Both fall together
        bondGold: 0.5, // Both safe havens, but can fall if liquidity crisis
        bondBitcoin: 0.2, // Less negative during crisis
        bondRealEstate: 0.3, // Less negative during crisis
        goldBitcoin: 0.4, // Both alternative assets, more correlated during crisis
        goldRealEstate: 0.2, // Slight positive during crisis
        bitcoinRealEstate: 0.3, // Slight positive during crisis
    };
    
    // Interpolate between baseline and crisis based on stress
    macro.assetCorrelations.stockBond = baseline.stockBond + (crisis.stockBond - baseline.stockBond) * combinedStress;
    macro.assetCorrelations.stockGold = baseline.stockGold + (crisis.stockGold - baseline.stockGold) * combinedStress;
    macro.assetCorrelations.stockBitcoin = baseline.stockBitcoin + (crisis.stockBitcoin - baseline.stockBitcoin) * combinedStress;
    macro.assetCorrelations.stockRealEstate = baseline.stockRealEstate + (crisis.stockRealEstate - baseline.stockRealEstate) * combinedStress;
    macro.assetCorrelations.bondGold = baseline.bondGold + (crisis.bondGold - baseline.bondGold) * combinedStress;
    macro.assetCorrelations.bondBitcoin = baseline.bondBitcoin + (crisis.bondBitcoin - baseline.bondBitcoin) * combinedStress;
    macro.assetCorrelations.bondRealEstate = baseline.bondRealEstate + (crisis.bondRealEstate - baseline.bondRealEstate) * combinedStress;
    macro.assetCorrelations.goldBitcoin = baseline.goldBitcoin + (crisis.goldBitcoin - baseline.goldBitcoin) * combinedStress;
    macro.assetCorrelations.goldRealEstate = baseline.goldRealEstate + (crisis.goldRealEstate - baseline.goldRealEstate) * combinedStress;
    macro.assetCorrelations.bitcoinRealEstate = baseline.bitcoinRealEstate + (crisis.bitcoinRealEstate - baseline.bitcoinRealEstate) * combinedStress;
    
    // Clamp correlations to valid range [-1, 1]
    macro.assetCorrelations.stockBond = Math.max(-1, Math.min(1, macro.assetCorrelations.stockBond));
    macro.assetCorrelations.stockGold = Math.max(-1, Math.min(1, macro.assetCorrelations.stockGold));
    macro.assetCorrelations.stockBitcoin = Math.max(-1, Math.min(1, macro.assetCorrelations.stockBitcoin));
    macro.assetCorrelations.stockRealEstate = Math.max(-1, Math.min(1, macro.assetCorrelations.stockRealEstate));
    macro.assetCorrelations.bondGold = Math.max(-1, Math.min(1, macro.assetCorrelations.bondGold));
    macro.assetCorrelations.bondBitcoin = Math.max(-1, Math.min(1, macro.assetCorrelations.bondBitcoin));
    macro.assetCorrelations.bondRealEstate = Math.max(-1, Math.min(1, macro.assetCorrelations.bondRealEstate));
    macro.assetCorrelations.goldBitcoin = Math.max(-1, Math.min(1, macro.assetCorrelations.goldBitcoin));
    macro.assetCorrelations.goldRealEstate = Math.max(-1, Math.min(1, macro.assetCorrelations.goldRealEstate));
    macro.assetCorrelations.bitcoinRealEstate = Math.max(-1, Math.min(1, macro.assetCorrelations.bitcoinRealEstate));
}

/**
 * Get correlation between two assets
 */
function getAssetCorrelation(asset1: TradableAsset, asset2: TradableAsset, macro: MacroState): number {
    // Create sorted pair key to look up correlation
    const assets = [asset1, asset2].sort();
    const key = `${assets[0]}_${assets[1]}`;
    
    // Map asset pairs to correlation keys
    const correlationMap: Record<string, keyof MacroState['assetCorrelations']> = {
        'bond_index_stock_index': 'stockBond',
        'gold_stock_index': 'stockGold',
        'bitcoin_stock_index': 'stockBitcoin',
        'real_estate_stock_index': 'stockRealEstate',
        'bond_index_gold': 'bondGold',
        'bitcoin_bond_index': 'bondBitcoin',
        'bond_index_real_estate': 'bondRealEstate',
        'bitcoin_gold': 'goldBitcoin',
        'gold_real_estate': 'goldRealEstate',
        'bitcoin_real_estate': 'bitcoinRealEstate',
    };
    
    const correlationKey = correlationMap[key];
    if (correlationKey) {
        return macro.assetCorrelations[correlationKey];
    }
    
    // Default to zero correlation if pair not found
    return 0;
}

/**
 * Generate correlated random shocks for assets
 * Uses Cholesky decomposition approach (simplified for 2-asset case)
 * 
 * @param asset - The asset to generate shock for
 * @param referenceAsset - The reference asset (stocks) to correlate with
 * @param referenceShock - Normalized random shock for reference asset (from normalRandom())
 * @param correlation - Correlation coefficient between assets
 * @param volatility - Daily volatility for this asset
 */
function generateCorrelatedShock(
    asset: TradableAsset,
    referenceAsset: TradableAsset | null,
    referenceShock: number | null,
    correlation: number,
    volatility: number
): number {
    // If no reference asset, return independent shock
    if (!referenceAsset || referenceShock === null) {
        return normalRandom() * volatility;
    }
    
    // Generate independent random component (normalized)
    const independentComponent = normalRandom();
    
    // Generate correlated shock: Z = ρ * X + sqrt(1 - ρ²) * Y
    // where X is the normalized reference shock, Y is normalized independent component, ρ is correlation
    // Then scale by this asset's volatility
    const correlatedShock = correlation * referenceShock + 
        Math.sqrt(Math.max(0, 1 - correlation * correlation)) * independentComponent;
    
    return correlatedShock * volatility;
}

/**
 * Calculate expected return for an asset based on macro conditions
 */
function calculateExpectedReturn(asset: TradableAsset, macro: MacroState, currentPrice: number): number {
    const config = ASSET_CONFIGS[asset];
    const baseReturn = typeof config.baseReturn === 'function'
        ? config.baseReturn(macro)
        : config.baseReturn;

    let returnAdjustment = 0;

    switch (asset) {
        case 'stock_index':
            // Base: inflation + 6%
            // Enhanced adjustments: stronger inverse rate relationship, better GDP impact, inflation sensitivity
            // Nuanced unemployment response: rising unemployment initially helps (signals rate cuts) before hurting (weak consumer spending)
            
            // Calculate unemployment trend (rising vs falling)
            const unemploymentChange = macro.unemploymentRate - macro.previousUnemploymentRate;
            const unemploymentTrend = unemploymentChange > 0.001 ? 1 : unemploymentChange < -0.001 ? -1 : 0; // 1 = rising, -1 = falling, 0 = stable
            
            // Initial positive reaction to rising unemployment (expecting rate cuts)
            // But negative reaction if unemployment is already high (weak consumer spending)
            let unemploymentImpact = 0;
            if (unemploymentTrend === 1 && macro.unemploymentRate < 0.06) {
                // Rising unemployment from low levels = positive (expecting rate cuts)
                unemploymentImpact = 0.15;
            } else if (macro.unemploymentRate > 0.08) {
                // High unemployment = negative (weak consumer spending, recession fears)
                unemploymentImpact = -(macro.unemploymentRate - 0.05) * 0.5;
            } else if (unemploymentTrend === -1) {
                // Falling unemployment = positive (strong economy)
                unemploymentImpact = 0.1;
            }
            
            returnAdjustment =
                macro.gdpGrowthRate * 0.8 + // Increased GDP impact (was 0.5)
                -macro.interestRate * 0.5 + // Stronger inverse correlation (was 0.3)
                -Math.max(0, macro.inflationRate - 0.03) * 0.4 + // Stronger negative response to high inflation
                (macro.marketSentiment - 0.5) * 0.12 + // Enhanced sentiment effect (can override fundamentals)
                macro.aiProductivityGain * 0.03 + // AI productivity boost
                -(macro.expectedInterestRate - macro.interestRate) * 0.3 + // Forward-looking: react to expected rate changes
                unemploymentImpact; // Nuanced unemployment response
            break;

        case 'bond_index':
            // Base: interestRate (yield matches fed rate)
            // Bond prices are inversely correlated with interest rate changes
            // This is handled separately in updateMarketPrices via price adjustment
            // Enhanced adjustments for inflation (negative), credit risk, fear index
            // fearIndex is 0-100 scale, normalize to 0-1
            const normalizedFear = macro.fearIndex / 100;
            // politicalStability is 0-100 scale, normalize to 0-1
            const normalizedStability = macro.politicalStability / 100;
            returnAdjustment =
                -macro.inflationRate * 0.3 + // Enhanced: inflation erodes real returns (was 0.2)
                (1 - normalizedStability) * 0.01 + // Credit risk
                -normalizedFear * 0.15; // Fear index: high fear = credit risk = lower bond returns
            break;

        case 'gold':
            // Base: inflationRate (preserve purchasing power)
            // Gold can be mined/manufactured, so it shouldn't have unlimited scarcity value
            // Cap adjustments to prevent unrealistic price explosions
            const realRate = macro.interestRate - macro.inflationRate;
            
            // Calculate raw adjustments
            // fearIndex is 0-100 scale, normalize to 0-1
            const normalizedFearGold = macro.fearIndex / 100;
            const goldFearComponent = normalizedFearGold * 0.20; // Reduced from 0.35
            const goldConfidenceComponent = (1 - macro.fiatConfidence / 100) * 0.10; // Reduced from 0.15
            const goldRealRateComponent = -realRate * 0.10; // Reduced from 0.15
            const goldLowConfidenceBonus = macro.fiatConfidence < 50 ? 0.05 : 0; // Reduced from 0.1
            
            // Calculate mean reversion: if gold has risen significantly above inflation-adjusted baseline,
            // apply downward pressure. Baseline is initial price adjusted for cumulative inflation.
            // We'll use a simple heuristic: if price is >3x inflation-adjusted, apply mean reversion
            const goldBaseline = 2800; // Initial price from constants
            const inflationAdjustedBaseline = goldBaseline * (1 + macro.cumulativeInflation);
            const priceRatio = currentPrice / inflationAdjustedBaseline;
            const meanReversionFactor = priceRatio > 3 ? -0.05 * (priceRatio - 3) : 0; // -5% per 1x above 3x
            const meanReversion = Math.max(-0.15, meanReversionFactor); // Cap mean reversion at -15%
            
            // Sum adjustments and cap total return adjustment
            const rawGoldAdjustment = goldFearComponent + goldConfidenceComponent + goldRealRateComponent + goldLowConfidenceBonus + meanReversion;
            returnAdjustment = Math.max(-0.10, Math.min(0.15, rawGoldAdjustment)); // Cap between -10% and +15%
            break;

        case 'bitcoin':
            // Base: inflationRate (grows relative to inflation due to fixed supply)
            // Bitcoin is perfectly scarce (unlike gold which can be mined), so it can have higher returns
            // But still cap to prevent unrealistic explosions
            // Hybrid behavior: weighted combination of "digital gold" and "risk-on tech"
            const adoptionFactor = macro.bitcoinAdoption / 100;
            
            // Gold-like component (digital gold behavior) - reduced multipliers
            const btcRealRate = macro.interestRate - macro.inflationRate;
            // fearIndex is 0-100 scale, normalize to 0-1
            const normalizedFearBtc = macro.fearIndex / 100;
            const goldLikeComponent = 
                normalizedFearBtc * 0.15 + // Reduced from 0.2
                (1 - macro.fiatConfidence / 100) * 0.10 + // Reduced from 0.15
                -btcRealRate * 0.08; // Reduced from 0.1
            
            // Tech-like component (risk-on tech asset behavior) - reduced multipliers
            const techLikeComponent = 
                macro.gdpGrowthRate * 0.25 + // Reduced from 0.4
                (macro.marketSentiment - 0.5) * 0.08 + // Reduced from 0.1
                macro.aiProductivityGain * 0.03; // Reduced from 0.05
            
            // Weight based on market conditions
            // fearIndex is 0-100 scale, so check > 60 (not 0.6) and < 30 (not 0.3)
            let goldWeight: number;
            if (macro.fearIndex > 60 || macro.marketSentiment < 0.4) {
                // High fear/low sentiment → 70% gold, 30% tech
                goldWeight = 0.7;
            } else if (macro.fearIndex < 30 && macro.marketSentiment > 0.6) {
                // Low fear/high sentiment → 30% gold, 70% tech
                goldWeight = 0.3;
            } else {
                // Default: 50/50 split
                goldWeight = 0.5;
            }
            
            const hybridComponent = goldLikeComponent * goldWeight + techLikeComponent * (1 - goldWeight);
            
            // Adoption factor - reduced and capped
            const adoptionComponent = adoptionFactor * 0.08; // Reduced from 0.12
            
            // Calculate mean reversion: if bitcoin has risen significantly above inflation-adjusted baseline,
            // apply downward pressure. Bitcoin can rise more than gold due to perfect scarcity, but still needs limits.
            const btcBaseline = 100000; // Initial price from constants
            const btcInflationAdjustedBaseline = btcBaseline * (1 + macro.cumulativeInflation);
            const btcPriceRatio = currentPrice / btcInflationAdjustedBaseline;
            const btcMeanReversionFactor = btcPriceRatio > 5 ? -0.04 * (btcPriceRatio - 5) : 0; // -4% per 1x above 5x
            const btcMeanReversion = Math.max(-0.20, btcMeanReversionFactor); // Cap mean reversion at -20%
            
            // Sum adjustments and cap total return adjustment (bitcoin can have higher cap than gold due to scarcity)
            const rawBtcAdjustment = hybridComponent + adoptionComponent + btcMeanReversion;
            returnAdjustment = Math.max(-0.15, Math.min(0.25, rawBtcAdjustment)); // Cap between -15% and +25%
            break;

        case 'real_estate':
            // Base: inflationRate + 2%
            // Enhanced adjustments: stronger mortgage rate sensitivity and affordability impact
            // Under Bitcoin standard, real estate may depreciate
            const btcPenalty = macro.monetaryStandard === 'bitcoin' ? -0.05 : 0;
            returnAdjustment =
                -macro.interestRate * 0.6 + // Stronger mortgage rate sensitivity (was 0.4)
                -Math.max(0, macro.interestRate - 0.05) * 0.2 + // Additional affordability impact for high rates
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
export function updateMarketPrices(macro: MacroState, currentDate?: Date): void {
    // Use provided date or current date as fallback
    const now = currentDate || new Date();
    const assets: TradableAsset[] = ['stock_index', 'bond_index', 'gold', 'bitcoin', 'real_estate'];

    // Track interest rate change for bond price inverse correlation
    const interestRateChange = previousInterestRate !== null
        ? macro.interestRate - previousInterestRate
        : 0;
    previousInterestRate = macro.interestRate;

    // Bond duration factor (average bond maturity in years)
    // Higher duration = more price sensitivity to rate changes
    const bondDuration = 7; // 7-year average duration

    // Correlation breakdown mechanism: detect stress conditions
    // fearIndex is 0-100 scale, so check > 70 (not 0.7)
    // When fearIndex > 70 AND inflationRate > 0.06: stocks and bonds can fall together
    const isCorrelationBreakdown = macro.fearIndex > 70 && macro.inflationRate > 0.06;
    // Normalize fearIndex to 0-1 for stress calculation
    const normalizedFear = macro.fearIndex / 100;
    macro.marketStress = isCorrelationBreakdown ? Math.min(1.0, normalizedFear * 0.8 + (macro.inflationRate - 0.06) * 5) : 0;
    
    // Update dynamic correlations based on current market stress
    updateAssetCorrelations(macro);
    
    // Calculate correlation breakdown shock if applicable
    const correlationShock = isCorrelationBreakdown 
        ? -(0.02 + Math.random() * 0.03) // -0.02 to -0.05 daily return
        : 0;

    // Generate reference shock for stocks (most liquid and influential asset)
    // Other assets will be correlated to this
    const stockConfig = ASSET_CONFIGS.stock_index;
    let stockAnnualVolatility = stockConfig.volatility;
    const stockDailyVolatility = stockAnnualVolatility / Math.sqrt(365);
    const stockReferenceShock = normalRandom(); // Independent shock for stocks

    for (const asset of assets) {
        const config = ASSET_CONFIGS[asset];
        const priceKey = getAssetPriceKey(asset);
        const currentPrice = macro.assetPrices[priceKey] || 0;

        if (currentPrice <= 0) continue; // Skip if price not initialized

        // Calculate expected annual return
        let expectedReturn = calculateExpectedReturn(asset, macro, currentPrice);

        // Convert annual return to daily return
        let dailyReturn = expectedReturn / 365;
        
        // Apply ongoing return modifiers from active events
        dailyReturn += getEventReturnModifiers(asset, macro, now);
        
        // Apply correlation breakdown shock to stocks and bonds
        if (isCorrelationBreakdown && (asset === 'stock_index' || asset === 'bond_index')) {
            dailyReturn += correlationShock;
        }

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

        // Apply volatility using correlated random shocks
        // Stocks are the reference asset; other assets correlate to stocks
        let randomShock: number;
        if (asset === 'stock_index') {
            // Stocks use independent shock (they are the reference)
            randomShock = stockReferenceShock * dailyVolatility;
        } else {
            // Other assets use correlated shocks relative to stocks
            const correlation = getAssetCorrelation(asset, 'stock_index', macro);
            randomShock = generateCorrelatedShock(
                asset,
                'stock_index',
                stockReferenceShock,
                correlation,
                dailyVolatility
            );
        }
        
        const randomFactor = 1 + randomShock;

        // Update price: geometric Brownian motion model
        // newPrice = currentPrice * exp(dailyReturn - 0.5 * dailyVolatility^2) * (1 + randomShock)
        // Simplified to: currentPrice * (1 + dailyReturn) * (1 + randomShock)
        // The -0.5 * dailyVolatility^2 term is small for daily returns, so we omit it
        let newPrice = currentPrice * (1 + dailyReturn) * randomFactor;
        
        // Apply bond price adjustment for interest rate changes (immediate price impact)
        if (asset === 'bond_index') {
            newPrice *= bondPriceMultiplier;
            // Bonds should have a minimum floor to prevent trending to zero
            // Minimum is 10% of initial price (bonds can lose value but shouldn't become worthless)
            const minBondPrice = 10; // 10% of initial bond index price of 100
            newPrice = Math.max(minBondPrice, newPrice);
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
